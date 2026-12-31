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
import { CATALOG_MAGNETICS } from './catalog-magnetics';
import { CATALOG_HEAT } from './catalog-heat';
import { CATALOG_MOISTURE } from './catalog-moisture';
import { CATALOG_OPTICS } from './catalog-optics';
import { CATALOG_SOLIDS } from './catalog-solids';
import { CATALOG_MEASURED } from './catalog-measured';
import { CATALOG_SEMI } from './catalog-semi';
import { EXAMPLE_NOTES, EXAMPLE_TYPE_INFO, EXAMPLE_TYPES, REFERENCES, type ExampleType } from './example-types';
import { HELPER_OF } from './helpers';
import { meshTip } from './compared';
import { noCounts, totalOf, worstOf, type Level } from './accuracy';
import { besideAccuracy, NOT_COMPARABLE, UNGRADED } from './accuracy-notes';
import { boundsReason, gradesOf, infoText, levelTags, merge, offText, type Grades } from './grades';
import { countLabel, outcome, type MeasuredSummary } from '../measured/record';

export type Category = 'multiphysics' | 'packaging' | 'heat' | 'structural' | 'em-static' | 'semiconductor' | 'rf' | 'optics' | 'acoustics' | 'fluids-rt';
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
	/** accuracy of every compared value, from compared.json and the measured records; null = none */
	grades?: Grades | null;
	/** what the result is compared with (example-types.ts; measured models: from the record) */
	types?: readonly ExampleType[];
	/** said before the visitor starts a long solve: seconds, measured */
	time?: string;
	/** study types of the sims file (studies.server.ts, prerendered) */
	studies?: readonly string[];
}

export const CATEGORIES: ReadonlyArray<{ id: Category; label: string; tip: string }> = [
	{ id: 'multiphysics', label: 'Multiphysics', tip: 'Coupled physics: one physics feeds another (couplings)' },
	{ id: 'packaging', label: 'Advanced packaging', tip: 'TSVs, interposers, die stacks, bumps, interconnect lines' },
	{ id: 'heat', label: 'Heat transfer', tip: 'Conduction, convection, radiation; steady and transient' },
	{ id: 'structural', label: 'Structural mechanics', tip: 'Linear elasticity, plane stress / strain, 3D' },
	{ id: 'em-static', label: 'Electrostatics / magnetostatics', tip: 'Capacitance, inductance, static fields' },
	{ id: 'semiconductor', label: 'Semiconductor devices', tip: 'Junctions and diodes: carrier densities, current, capacitance' },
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
	{ id: 'probe-pads-on-silicon', title: 'Probe pads on silicon', category: 'em-static', physics: ['electrostatics'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'charge panels over a silicon half space give the same capacitance within 0.6 %; five meshes; no evaluation case' }, tags: ['capacitance', 'silicon', 'probe pads', 'chip', 'author model inputs'] },
	{ id: 'pads-above-silicon-chip', title: 'Two pads above a silicon chip', category: 'em-static', physics: ['electrostatics'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'charge panels above a silicon half space give the same capacitance within 1 %; four meshes; no evaluation case' }, tags: ['capacitance', 'stray capacitance', 'silicon', 'chip', 'author model inputs'] },
	{ id: 'coax-pin-before-pads', title: 'Coax pin in front of two pads', category: 'em-static', physics: ['electrostatics'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'three meshes; both pads as the grounded one; no evaluation case' }, tags: ['capacitance', 'coax connector', 'pin', 'sweep', 'author model inputs'] },
	{ id: 'ln-strips-end-electrodes', title: 'Lithium niobate strip between two others with electrodes at their ends', category: 'em-static', physics: ['electrostatics'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: '2D section where the electrodes run the whole length; three meshes; no evaluation case' }, tags: ['lithium niobate', 'electrodes', 'crystal', 'electric field', 'author model inputs'] },
	{ id: 'silicon-comb-pull', title: 'Silicon combs pulled together by a voltage', category: 'em-static', physics: ['electrostatics'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'force against the change of the capacitance with a small shift; forces on the two combs cancel; three meshes; no evaluation case' }, tags: ['comb drive', 'electrostatic force', 'capacitance', 'periodic', 'silicon', 'MEMS', 'author model inputs'] },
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
	return [...CATALOG_A, ...CATALOG_BC, ...CATALOG_MP, ...CATALOG_DRIVEN, ...CATALOG_MODES, ...CATALOG_PKG, ...CATALOG_SOLIDS, ...CATALOG_MAGNETICS, ...CATALOG_HEAT, ...CATALOG_MOISTURE, ...CATALOG_OPTICS, ...CATALOG_MEASURED, ...CATALOG_SEMI].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).map((e) => ({ ...e, types: e.types ?? EXAMPLE_TYPES[e.id] ?? [], grades: gradesOf(e.id) }));
})();

/**
 * Library listing rule (landing page and workbench picker, one rule; coordinator, DevLog-021): EM problems solved through
 * the acoustics module show the field as pressure in Pa (wrong quantity and unit), so they stay out of the library until
 * an EM module runs them. They remain openable by `?sim=`. Other analogs (same module, exact maps) stay listed.
 */
export const HIDDEN_ANALOGS: ReadonlySet<string> = new Set(CATALOG.filter((e) => e.analog && e.physics.includes('acoustics') && e.category !== 'acoustics').map((e) => e.id));
/** Helpers of a measured model (helpers.ts) are not listed either: the Measured view of the main model opens them. */
const isListed = (id: string): boolean => !HIDDEN_ANALOGS.has(id) && !Object.hasOwn(HELPER_OF, id);
/** Catalog entries the library lists. */
export const LISTED_ENTRIES: readonly CatalogEntry[] = CATALOG.filter((e) => isListed(e.id));
/** Sims ids the library lists (from the existing files, e.g. sims.ts SIM_IDS). */
export const listedIds = (ids: readonly string[]): string[] => ids.filter(isListed);

/** Entries with the outcome of their result records (measured/files.ts loadSummaries): pass state and counts are never typed in the catalog. */
export function withMeasured(entries: readonly CatalogEntry[], sums: Readonly<Record<string, MeasuredSummary>>): CatalogEntry[] {
	return entries.map((e) => {
		const m = sums[e.id];
		if (!m) return e;
		// a model with its own harness run against another reference keeps that run in `ref`
		return { ...e, measured: m, grades: merge(e.grades ?? null, m.grades ?? null), ref: e.measured === undefined ? e.ref : { status: outcome(m), targets: countLabel(m), date: m.date, via: 'harness' } };
	});
}

/** Accuracy of a model in small tags (LevelTags.svelte), as one text and as one kind (the level of its worst value). */
export interface ResultTag { text: string; kind: Level | 'none'; tip: string; tags: Array<{ kind: Level | 'none'; text: string }> }
export function resultTag(e: CatalogEntry): ResultTag {
	const g = e.grades;
	if (!g) { const text = NOT_COMPARABLE.has(e.id) ? 'no result to compare with' : e.types?.includes('solver') ? 'comparison not finished' : 'not graded'; return { text, kind: 'none', tip: reasonOf(e), tags: [{ kind: 'none', text }] }; }
	const tags = levelTags(g), more = infoText(g.info);
	return { text: tags.map((t) => t.text).join(', '), kind: worstOf(g.counts)!, tip: `${tags.map((t) => t.tip).join(', ')}${more ? `. ${more}` : ''}`, tags };
}
/** Why a model has no accuracy. */
export const reasonOf = (e: CatalogEntry): string => UNGRADED[e.id] ?? boundsReason(e.id) ?? (e.measured !== undefined ? 'The values to compare have not been computed yet' : e.types?.includes('solver') ? 'The comparison with another solver is not finished' : 'No published value and no formula to compare with');
/** What the hover card says beside the values: a different setup, the mesh, values not shown. */
export function gradeNotes(e: CatalogEntry): string[] {
	const g = e.grades, hidden = g ? totalOf(g.counts) - totalOf(g.unpublished ?? noCounts()) - g.worst.length : 0;
	return [
		...(hidden > 0 ? [`${hidden} more value${hidden > 1 ? 's' : ''}, all closer${g?.offs ? ' in percent' : ''}, in the table of the open model`] : []),
		// a value that a tag names and the list above does not hold
		...(g?.offs ?? []).filter((o) => !g!.worst.some((w) => w.label === o.label)).map((o) => `${offText(o)}: ${o.label}`),
		...(g && infoText(g.info, g.unpublishedInfo) ? [infoText(g.info, g.unpublishedInfo)] : []),
		...(g?.small ? [g.small] : []),
		...besideAccuracy(e.id),
		...((e.measured === undefined ? meshTip(e.id, e.ref.status) : null)?.split('\n') ?? []),
	];
}

/** Case-insensitive match of every whitespace-separated word against id, title, physics, case ids, tags, category, example type. */
export function matches(e: CatalogEntry, query: string): boolean {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (!words.length) return true;
	const cat = CATEGORIES.find((c) => c.id === e.category)?.label ?? '';
	const hay = [e.id, e.title, cat, ...e.physics, ...e.evalCases, ...e.tags, typesText(e), e.analog ?? '', ...(e.measured !== undefined ? ['measured', ...(e.measured?.citations ?? [])] : []), ...(e.couplings ?? []).map((c) => c.type)].join(' ').toLowerCase();
	return words.every((w) => hay.includes(w));
}

/** Catalog restricted to the sims files that exist (`available` = sims.ts SIM_IDS), plus bare entries for files without one. */
export function libraryFor(available: readonly string[], entries: readonly CatalogEntry[] = CATALOG): { entries: CatalogEntry[]; uncatalogued: string[] } {
	const have = new Set(available);
	const listed = new Set(entries.map((e) => e.id));
	return { entries: entries.filter((e) => have.has(e.id)), uncatalogued: available.filter((id) => !listed.has(id)) };
}

/** Example types in plain words. */
export const typesText = (e: CatalogEntry): string => EXAMPLE_TYPE_INFO.filter((t) => e.types?.includes(t.id)).map((t) => t.label).join(', ');

/** Reference of the comparison and what else is known about it, one text per line (hover card). */
export function referenceLines(e: CatalogEntry): { reference: string[]; notes: string[] } {
	const note = EXAMPLE_NOTES[e.id];
	return {
		reference: e.measured !== undefined ? (e.measured?.citations ?? []) : REFERENCES[e.id] ? [REFERENCES[e.id]!] : [],
		notes: [...(note?.see ? [`The comparison runs on: ${CATALOG.find((x) => x.id === note.see)?.title ?? note.see}`] : []), ...(note?.text ? [note.text] : []), ...(e.analog ? [`Solved as an equivalent problem: ${e.analog}`] : [])],
	};
}
