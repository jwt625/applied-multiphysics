// SPDX-License-Identifier: GPL-3.0-or-later
// Example library catalog (lane W3, DevLog-021): one entry per sims/<id>.yaml, grouped by category, with the paired
// eval case and the result of the last engine run against its reference. Entries for the class-b / class-c sims of
// lane W4 live in ./catalog-bc.ts, the multiphysics sims of lane MX in ./catalog-mp.ts (DevLog-029). No physical value
// is stated here; `ref` records only run outcomes (pass / fail / pending / not run) and where they were logged (logs/,
// repo-relative).

import { CATALOG_BC } from './catalog-bc';
import { CATALOG_MP } from './catalog-mp';
import { CATALOG_DRIVEN } from './catalog-driven';
import { CATALOG_MODES } from './catalog-modes';
import { CATALOG_PKG } from './catalog-pkg';
import { CATALOG_MEASURED } from './catalog-measured';
import { countLabel, countTip, outcome, type MeasuredSummary } from '../measured/record';

export type Category = 'multiphysics' | 'packaging' | 'heat' | 'structural' | 'em-static' | 'rf' | 'optics' | 'acoustics' | 'fluids-rt';
export type Dim = '2D' | 'axisym' | '3D';
export type EvalClass = 'a' | 'b' | 'c';
/** pass / fail / error / pending: gated targets of the case on this sims file; info: only non-gated targets ran; not-run: no harness run of this file (e.g. a showcase variant) */
export type RefStatus = 'pass' | 'fail' | 'error' | 'pending' | 'info' | 'not-run';

export interface RefInfo {
	status: RefStatus;
	/** ISO date of the run */
	date?: string;
	/** e.g. '7/7 gated' */
	targets?: string;
	/** how it was run: 'harness' (cli.ts with the case's own spec), 'harness-api' (case spec replaced in memory), 'engine' (direct calls) */
	via?: 'harness' | 'harness-api' | 'engine';
	/** repo-relative log path */
	log?: string;
	note?: string;
}

export interface CatalogEntry {
	/** sims file id (sims/<id>.yaml) */
	id: string;
	title: string;
	category: Category;
	/** engine physics module types in the spec */
	physics: string[];
	/** dimension of the model as solved (a 1D case solved on a 2D strip is 2D) */
	dimension: Dim;
	/** paired eval cases (first = the one whose reference `ref` reports) */
	evalCases: string[];
	evalClass: EvalClass[];
	/** `status` field of the first eval case (amp-eval/0) */
	caseStatus?: string;
	ref: RefInfo;
	tags: string[];
	/** has a Play view (sims.ts HEROES) */
	hero?: boolean;
	/** solved with another module's identical equation (e.g. TE cutoffs with the acoustics eigen solver) */
	analog?: string;
	/** coupling chain of a multiphysics model (spec `couplings`, C11): coupling type and the physics types it links */
	couplings?: Array<{ type: string; from: string; to: string }>;
	/** checked against measured data from a publication: the outcome from eval/measured (withMeasured), null = no result record */
	measured?: MeasuredSummary | null;
}

export const CATEGORIES: ReadonlyArray<{ id: Category; label: string; tip: string }> = [
	{ id: 'multiphysics', label: 'Multiphysics', tip: 'Coupled physics: one physics feeds another (couplings)' },
	{ id: 'packaging', label: 'Advanced packaging', tip: 'TSVs, interposers, die stacks, bumps, interconnect lines' },
	{ id: 'heat', label: 'Heat transfer', tip: 'Conduction, convection, radiation; steady and transient' },
	{ id: 'structural', label: 'Structural mechanics', tip: 'Linear elasticity, plane stress / strain, 3D' },
	{ id: 'em-static', label: 'Electrostatics / magnetostatics', tip: 'Capacitance, inductance, static fields' },
	{ id: 'rf', label: 'RF / microwave', tip: 'Cavities, waveguides, transmission lines' },
	{ id: 'optics', label: 'Wave optics / photonics', tip: 'Waveguide modes, photonic band edges' },
	{ id: 'acoustics', label: 'Acoustics', tip: 'Pressure acoustics eigenmodes' },
	{ id: 'fluids-rt', label: 'Fluids / real-time', tip: 'Flow and real-time (Play) kernels' },
];

const BASE = { date: '2026-11-06' } as const;
const CLI_A = 'logs/W3-eval-class-a-20261106T205440.log';
const CLI_C = 'logs/W3-eval-c-20261106T205756.log';

export const CATALOG_A: CatalogEntry[] = [
	// heat transfer
	{ id: 'nafems-t4', title: 'NAFEMS T4 plate', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['HT-01'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '1/1 gated (+1 info)', via: 'harness', log: CLI_A }, tags: ['NAFEMS', 'convection', 'steady'] },
	{ id: 'heat-plate-fin', title: 'Heat-spreading plate', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['HT-01'], evalClass: ['a'], caseStatus: 'unvalidated', hero: true,
		ref: { status: 'not-run', note: 'showcase model built on NAFEMS T4; the HT-01 gate runs on nafems-t4' }, tags: ['showcase', 'convection', 'steady'] },
	{ id: 'nafems-t3', title: 'NAFEMS T3 transient bar', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['HT-02'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '1/1 gated (+1 info)', via: 'harness', log: CLI_A }, tags: ['NAFEMS', 'transient', '1D on a strip'] },
	{ id: 'nafems-t2', title: 'NAFEMS T2 radiating rod', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['HT-03'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '1/1 gated (+1 info)', via: 'harness', log: CLI_A }, tags: ['NAFEMS', 'radiation', 'nonlinear', '1D on a strip'] },
	{ id: 'semi-infinite-convection', title: 'Semi-infinite solid, sudden convection', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['HT-04'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '4/4 gated', via: 'harness', log: CLI_A }, tags: ['Carslaw-Jaeger', 'transient', 'convection', '1D on a strip'] },
	// structural mechanics
	{ id: 'kirsch-plate', title: 'Plate with a hole', category: 'structural', physics: ['elastic'], dimension: '2D', evalCases: ['SM-01'], evalClass: ['a'], caseStatus: 'unvalidated', hero: true,
		ref: { status: 'not-run', note: 'showcase model; the SM-01 gate runs on kirsch-exact' }, tags: ['showcase', 'stress concentration', 'plane stress'] },
	{ id: 'kirsch-exact', title: 'Kirsch plate, exact traction', category: 'structural', physics: ['elastic'], dimension: '2D', evalCases: ['SM-01'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '5/5 gated', via: 'harness', log: CLI_A }, tags: ['Kirsch', 'stress concentration', 'plane stress'] },
	{ id: 'nafems-le1', title: 'NAFEMS LE1 elliptic membrane', category: 'structural', physics: ['elastic'], dimension: '2D', evalCases: ['SM-02'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '1/1 gated', via: 'harness', log: CLI_A }, tags: ['NAFEMS', 'plane stress'] },
	{ id: 'lame-cylinder', title: 'Lame thick cylinder (SSLV04A)', category: 'structural', physics: ['elastic'], dimension: '2D', evalCases: ['SM-21'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '7/7 gated', via: 'harness-api', log: 'logs/W3-run-new-20261106T205928.log', note: 'case spec and probe extracts set in memory (case file has no extracts; length unit taken as m)' }, tags: ['Code_Aster', 'Lame', 'pressure', 'plane stress'] },
	// electrostatics / magnetostatics
	{ id: 'coax-line', title: 'Coaxial line', category: 'em-static', physics: ['electrostatics'], dimension: '2D', evalCases: ['EM-01'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '3/3 gated', via: 'harness', log: CLI_A }, tags: ['TEM', 'capacitance', 'Z0'] },
	{ id: 'two-spheres', title: 'Two conducting spheres', category: 'em-static', physics: ['electrostatics'], dimension: 'axisym', evalCases: ['EM-02'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '3/3 gated', via: 'harness', log: CLI_C }, tags: ['Palace', 'capacitance matrix'] },
	{ id: 'helmholtz-em04', title: 'Helmholtz coil, checked against the exact field', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: ['EM-04'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '3/3 gated (2 pending)', via: 'harness', log: CLI_A }, tags: ['coil', 'B field'] },
	{ id: 'helmholtz-coil', title: 'Helmholtz coil', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: ['EM-04'], evalClass: ['a'], caseStatus: 'unvalidated', hero: true,
		ref: { status: 'not-run', note: 'showcase model; the check against the exact field runs on the other Helmholtz coil model' }, tags: ['showcase', 'coil', 'B field'] },
	{ id: 'coplanar-rings', title: 'Coplanar current rings', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: ['EM-03'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '3/3 gated (+1 info)', via: 'harness', log: CLI_C }, tags: ['Palace', 'inductance matrix'] },
	// RF / microwave
	{ id: 'cylinder-cavity-axisym', title: 'Cylindrical cavity eigenmodes (axisymmetric)', category: 'rf', physics: ['emw-axisym'], dimension: 'axisym', evalCases: ['RF-21', 'RF-01'], evalClass: ['a', 'c'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: '6/6 gated', via: 'harness', log: CLI_A, note: 'RF-01 (class c): frequencies info only, 2 Q targets pending (no conductor-loss Q)' }, tags: ['cavity', 'eigenmodes', 'Palace'] },
	{ id: 'cylinder-cavity-qd', title: 'Cylindrical cavity, dielectric Q (3D)', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: ['RF-21'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'info', targets: 'Q_dielectric (non-gated)', via: 'harness', log: CLI_A }, tags: ['cavity', 'eigenmodes', 'loss'] },
	{ id: 'cylinder-cavity', title: 'Cylindrical cavity eigenmodes', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: ['RF-21', 'RF-01'], evalClass: ['a', 'c'], caseStatus: 'unvalidated', hero: true,
		ref: { status: 'not-run', note: 'showcase model (3D); the RF-21 gate runs on cylinder-cavity-axisym' }, tags: ['showcase', 'cavity', 'eigenmodes'] },
	{ id: 'wr90-te-cutoffs', title: 'WR-90 TE cutoffs (scalar analog)', category: 'rf', physics: ['acoustics'], dimension: '2D', evalCases: ['RF-02'], evalClass: ['a'], caseStatus: 'unvalidated',
		analog: 'TE cutoffs = Neumann eigenvalues of the cross-section, solved with the acoustics eigen solver at c = c0',
		ref: { ...BASE, status: 'pass', targets: '3/3 gated (2 S-parameter targets pending)', via: 'harness-api', log: 'logs/W3-run-new-20261106T205928.log', note: 'case spec and eigen extracts set in memory' }, tags: ['waveguide', 'cutoff', 'analog'] },
	// wave optics / photonics
	{ id: 'si-slab-te0', title: 'Si slab waveguide TE0', category: 'optics', physics: ['em-modes'], dimension: '2D', evalCases: ['WO-01'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: 'neff_TE0 gated', via: 'harness', log: CLI_A }, tags: ['slab', 'mode solver', 'SOI'] },
	{ id: 'si-slab-tm0', title: 'Si slab waveguide TM0', category: 'optics', physics: ['em-modes'], dimension: '2D', evalCases: ['WO-01'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...BASE, status: 'pass', targets: 'neff_TM0 gated', via: 'harness', log: CLI_A }, tags: ['slab', 'mode solver', 'SOI'] },
	{ id: 'si-rib-waveguide', title: 'Rib waveguide modes', category: 'optics', physics: ['em-modes'], dimension: '2D', evalCases: ['WO-02'], evalClass: ['b'], caseStatus: 'unvalidated', hero: true,
		ref: { status: 'pending', note: 'WO-02 spec pending in the case (slab-thickness sweep targets not in the harness)' }, tags: ['showcase', 'rib', 'mode solver', 'SOI'] },
	{ id: 'bragg-edge-lower', title: 'Bragg stack, lower gap edge (scalar analog)', category: 'optics', physics: ['acoustics'], dimension: '2D', evalCases: ['WO-21'], evalClass: ['a'], caseStatus: 'unvalidated',
		analog: 'normal-incidence scalar wave equation (c = c0 / n, uniform rho); zone-edge mode of the half cell',
		ref: { ...BASE, status: 'pass', targets: '3/3 with bragg-edge-upper', via: 'engine', log: 'logs/W3-run-bragg-20261106T205736.log', note: 'ratios f / f0 computed in the run script; relative error <= 2e-9 at the finest level' }, tags: ['photonic crystal', 'band gap', 'analog', '1D on a strip'] },
	{ id: 'bragg-edge-upper', title: 'Bragg stack, upper gap edge (scalar analog)', category: 'optics', physics: ['acoustics'], dimension: '2D', evalCases: ['WO-21'], evalClass: ['a'], caseStatus: 'unvalidated',
		analog: 'normal-incidence scalar wave equation (c = c0 / n, uniform rho); zone-edge mode of the half cell',
		ref: { ...BASE, status: 'pass', targets: '3/3 with bragg-edge-lower', via: 'engine', log: 'logs/W3-run-bragg-20261106T205736.log', note: 'ratios f / f0 computed in the run script; relative error <= 2e-9 at the finest level' }, tags: ['photonic crystal', 'band gap', 'analog', '1D on a strip'] },
	// acoustics
	{ id: 'box-acoustics', title: 'Room acoustics, box modes', category: 'acoustics', physics: ['acoustics'], dimension: '3D', evalCases: ['AC-02'], evalClass: ['a'], caseStatus: 'unvalidated', hero: true,
		ref: { ...BASE, status: 'pass', targets: '10/10 gated', via: 'harness', log: CLI_A }, tags: ['showcase', 'room modes', 'eigenmodes'] },
];

/** Every catalog entry (class a + existing sims here, W4 class b / c in catalog-bc.ts, MX multiphysics in catalog-mp.ts); first entry per id wins. */
export const CATALOG: CatalogEntry[] = (() => {
	const seen = new Set<string>();
	return [...CATALOG_A, ...CATALOG_BC, ...CATALOG_MP, ...CATALOG_DRIVEN, ...CATALOG_MODES, ...CATALOG_PKG, ...CATALOG_MEASURED].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
})();

/**
 * Library listing rule (landing page and workbench picker, one rule; coordinator, DevLog-021): EM problems solved through
 * the acoustics module show the field as pressure in Pa (wrong quantity and unit), so they stay out of the library until
 * an EM module runs them. They remain openable by `?sim=`. Other analogs (same module, exact maps) stay listed.
 */
export const HIDDEN_ANALOGS: ReadonlySet<string> = new Set(CATALOG.filter((e) => e.analog && e.physics.includes('acoustics') && e.category !== 'acoustics').map((e) => e.id));
/** Catalog entries the library lists. */
export const LISTED_ENTRIES: readonly CatalogEntry[] = CATALOG.filter((e) => !HIDDEN_ANALOGS.has(e.id));
/** Sims ids the library lists (from the existing files, e.g. sims.ts SIM_IDS). */
export const listedIds = (ids: readonly string[]): string[] => ids.filter((id) => !HIDDEN_ANALOGS.has(id));

/** Entries with the outcome of their result records (measured/files.ts loadSummaries): pass state and counts are never typed in the catalog. */
export function withMeasured(entries: readonly CatalogEntry[], sums: Readonly<Record<string, MeasuredSummary>>): CatalogEntry[] {
	return entries.map((e) => {
		const m = sums[e.id];
		if (!m) return e;
		// a model with its own harness run against another reference keeps that run in `ref`
		return { ...e, measured: m, ref: e.measured === undefined ? e.ref : { status: outcome(m), targets: countLabel(m), date: m.date, via: 'harness' } };
	});
}

/** Evidence filter: every model checked against measured data, those within every limit, those with a value not reproduced. */
export type Evidence = 'measured' | 'measured-pass' | 'measured-miss';
export const EVIDENCE: ReadonlyArray<{ id: Evidence; label: string; tip: string }> = [
	{ id: 'measured', label: 'Measured', tip: 'Models checked against measured values from published papers' },
	{ id: 'measured-pass', label: 'all within limit', tip: 'Every graded measured value is reproduced within its limit' },
	{ id: 'measured-miss', label: 'with misses', tip: 'At least one graded measured value is not reproduced within its limit' },
];
export function hasEvidence(e: CatalogEntry, ev: Evidence): boolean {
	if (e.measured === undefined) return false;
	return ev === 'measured' || (!!e.measured && outcome(e.measured) === (ev === 'measured-pass' ? 'pass' : 'fail'));
}

/** Tag of a measured entry: "3/4", tinted by the outcome; null for the other entries. */
export function measuredTag(e: CatalogEntry): { text: string; kind: 'pass' | 'fail' | 'pending' | 'info' } | null {
	if (e.measured === undefined) return null;
	return e.measured ? { text: countLabel(e.measured), kind: outcome(e.measured) } : { text: 'no result', kind: 'pending' };
}

export interface Filters {
	evidence?: Evidence | null;
	categories?: readonly Category[];
	physics?: readonly string[];
	dims?: readonly Dim[];
	classes?: readonly EvalClass[];
}

/** Case-insensitive match of every whitespace-separated word against id, title, physics, case ids, tags, category. */
export function matches(e: CatalogEntry, query: string, f: Filters = {}): boolean {
	if (f.categories?.length && !f.categories.includes(e.category)) return false;
	if (f.physics?.length && !e.physics.some((p) => f.physics!.includes(p))) return false;
	if (f.dims?.length && !f.dims.includes(e.dimension)) return false;
	if (f.classes?.length && !e.evalClass.some((c) => f.classes!.includes(c))) return false;
	if (f.evidence && !hasEvidence(e, f.evidence)) return false;
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (!words.length) return true;
	const cat = CATEGORIES.find((c) => c.id === e.category)?.label ?? '';
	const hay = [e.id, e.title, cat, ...e.physics, ...e.evalCases, ...e.tags, e.analog ?? '', ...(e.measured !== undefined ? ['measured', ...(e.measured?.citations ?? [])] : []), ...(e.couplings ?? []).map((c) => c.type)].join(' ').toLowerCase();
	return words.every((w) => hay.includes(w));
}

/** Catalog restricted to the sims files that exist (`available` = sims.ts SIM_IDS), plus bare entries for files without one. */
export function libraryFor(available: readonly string[], entries: readonly CatalogEntry[] = CATALOG): { entries: CatalogEntry[]; uncatalogued: string[] } {
	const have = new Set(available);
	const listed = new Set(entries.map((e) => e.id));
	return { entries: entries.filter((e) => have.has(e.id)), uncatalogued: available.filter((id) => !listed.has(id)) };
}

/** Tooltip text of an entry: eval case(s), reference, run status, physics. */
export function entryTip(e: CatalogEntry): string {
	const r = e.ref;
	const lines = e.measured !== undefined ? [
		e.title,
		...(e.measured ? [countTip(e.measured), ...e.measured.citations] : ['No result record for this model yet']),
	] : [
		`${e.title} (sims/${e.id}.yaml)`,
		`Eval: ${e.evalCases.join(', ') || 'none'}${e.evalClass.length ? ` (class ${e.evalClass.join(' / ')})` : ''}${e.caseStatus ? `, case ${e.caseStatus}` : ''}`,
		`Reference: ${r.status}${r.targets ? `, ${r.targets}` : ''}${r.date ? `, ${r.date}` : ''}${r.via ? ` (${r.via})` : ''}`,
	];
	if (r.note) lines.push(r.note);
	lines.push(`Physics: ${e.physics.join(', ')}; ${e.dimension}`);
	if (e.couplings?.length) lines.push(`Couplings: ${e.couplings.map((c) => `${c.type} (${c.from} -> ${c.to})`).join(', ')}`);
	if (e.analog) lines.push(`Analog: ${e.analog}`);
	if (e.tags.length) lines.push(`Tags: ${e.tags.join(', ')}`);
	return lines.join('\n');
}

/** Physics chain of a coupled entry in coupling order (e.g. currents -> heat -> elastic); null without couplings. */
export function physicsChain(e: CatalogEntry): string[] | null {
	const cs = e.couplings ?? [];
	if (!cs.length) return null;
	const out: string[] = [];
	const add = (p: string) => { if (!out.includes(p)) out.push(p); };
	// sources first (a physics no coupling feeds), then follow the couplings breadth first
	const fed = new Set(cs.map((c) => c.to));
	for (const c of cs) if (!fed.has(c.from)) add(c.from);
	for (let i = 0; i < out.length; i++) for (const c of cs) if (c.from === out[i]) add(c.to);
	for (const c of cs) { add(c.from); add(c.to); }
	return out;
}
