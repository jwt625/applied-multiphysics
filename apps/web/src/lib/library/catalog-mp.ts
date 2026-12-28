// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries for the multiphysics sims (lane MX owns this file's contents; DevLog-029, DevLog-035).
// Shape: CatalogEntry from ./catalog.ts (type-only import, no cycle at runtime); category 'multiphysics' and the
// `couplings` chain ({type, from, to} with physics types, C11). One entry per new sims/<id>.yaml; `ref` records run
// outcomes only (no values; numbers in DevLog-035 s.12). `physics` lists the chain in coupling order. Runs: scratch
// runner (validate + prepareRun + runStudy + the sim's evaluation tables), default mesh, single level (no Richardson).

import type { CatalogEntry } from './catalog';

const RUN = { date: '2026-11-07', via: 'engine', log: 'logs/MX-run-all-20261107T094211.jsonl' } as const;
// rerun after the audit fixes (lane FC, DevLog-035 s.13): LE11 exact arc points; gaas after the modal-mass quadrature fix
const RUN_FC = { ...RUN, log: 'logs/FC-run-20261107T101942.jsonl' } as const;

export const CATALOG_MP: CatalogEntry[] = [
	{ id: 'poled-ln-beam-cell', title: 'Lithium niobate beam with turned halves', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'five pairs of equal frequency, as the symmetry of the turned halves asks; four meshes; the same beam of one crystal; no evaluation case' },
		tags: ['lithium niobate', 'periodically poled', 'piezoelectric', 'Floquet', 'zone edge', 'GHz', 'author model inputs'] },
	{ id: 'clamped-ln-drum', title: 'Lithium niobate drum', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'thin-plate formula for the first tone; four meshes; pairs of equal pitch from the threefold axis; no evaluation case' },
		tags: ['lithium niobate', 'plate', 'piezoelectric', 'drum', 'threefold crystal', 'MHz', 'author model inputs'] },
	// thermal stress
	{ id: 'nafems-t1-hotspot', title: 'NAFEMS T1 hot spot', category: 'multiphysics', physics: ['heat', 'elastic'], dimension: '2D',
		evalCases: ['CP-21'], evalClass: ['a'], caseStatus: 'unvalidated', ref: { status: 'pass', date: '2026-11-18', targets: '1/1 gated', via: 'harness', log: 'logs/eval-20261118T134452-summary.md', note: 'sigma_yy at D vs 50 MPa, after the curved-boundary mesh fix' },
		couplings: [{ type: 'thermal-expansion', from: 'heat', to: 'elastic' }], tags: ['NAFEMS', 'thermal stress', 'plane stress', 'inclusion'] },
	{ id: 'nafems-le11', title: 'NAFEMS LE11 thermal stress (axisym)', category: 'multiphysics', physics: ['heat', 'elastic'], dimension: 'axisym',
		evalCases: ['CP-02'], evalClass: ['a'], caseStatus: 'unvalidated', ref: { ...RUN_FC, status: 'pass', targets: '1/1 gated (single level)', note: 'sigma_zz at A vs -105 MPa (CP-02)' },
		couplings: [{ type: 'thermal-expansion', from: 'heat', to: 'elastic' }], tags: ['NAFEMS', 'thermal stress', 'axisymmetric', 'heat source'] },
	{ id: 'bimetal-strip', title: 'Bimetal strip, Cu on Al', category: 'multiphysics', physics: ['heat', 'elastic'], dimension: '2D',
		evalCases: [], evalClass: [], ref: { ...RUN, status: 'info', note: 'uy(L/4) - uy(0) vs Timoshenko 1925 closed form (validation/mp)' },
		couplings: [{ type: 'thermal-expansion', from: 'heat', to: 'elastic' }], tags: ['Timoshenko', 'bimorph', 'curvature', 'plane stress', 'author model inputs'] },
	{ id: 'chip-warpage-2d', title: 'Interposer-on-substrate warpage (2D)', category: 'multiphysics', physics: ['heat', 'elastic'], dimension: '2D',
		evalCases: [], evalClass: [], ref: { ...RUN, status: 'info', note: 'bow vs laminate closed form; ECTC 2011 3D value qualitative only' },
		couplings: [{ type: 'thermal-expansion', from: 'heat', to: 'elastic' }], tags: ['packaging', 'warpage', 'CTE mismatch', 'plane strain', 'ECTC'] },
	// Joule heating
	{ id: 'joule-wire', title: 'Joule-heated wire', category: 'multiphysics', physics: ['currents', 'heat'], dimension: 'axisym',
		evalCases: ['CP-03'], evalClass: ['c'], caseStatus: 'unvalidated', ref: { ...RUN, status: 'pass', targets: '2/2 gated (single level)', note: 'T_center, T_surface vs the CP-03 closed form' },
		couplings: [{ type: 'joule-heating', from: 'currents', to: 'heat' }], tags: ['Joule', 'convection', 'Rohsenow-Choi', 'Ansys VM58'] },
	{ id: 'hot-arm-actuator', title: 'Si hot-arm electrothermal actuator', category: 'multiphysics', physics: ['currents', 'heat', 'elastic'], dimension: '3D',
		evalCases: ['CP-04'], evalClass: ['c'], caseStatus: 'untestable', ref: { ...RUN, status: 'info', note: 'informative: 300 K properties; the VM223 target needs k(T), alpha(T), h(T), radiation, NLGEOM' },
		couplings: [{ type: 'joule-heating', from: 'currents', to: 'heat' }, { type: 'thermal-expansion', from: 'heat', to: 'elastic' }], tags: ['MEMS', 'electrothermal', 'actuator', 'Ansys VM223'] },
	// photonic couplings
	{ id: 'si-microheater-to', title: 'Si microheater phase shifter', category: 'multiphysics', physics: ['currents', 'heat', 'em-modes'], dimension: '2D',
		evalCases: [], evalClass: [], ref: { ...RUN, status: 'info', note: 'Ppi vs measured P_pi 8.5 mW (Wang 2020); out-of-plane heater current I = sqrt(P / R)' },
		couplings: [{ type: 'joule-heating', from: 'currents', to: 'heat' }, { type: 'thermo-optic', from: 'heat', to: 'em-modes' }], tags: ['thermo-optic', 'Joule', 'silicon photonics', 'phase shifter', 'P_pi', '1550 nm'] },
	{ id: 'tfln-mzm-eo', title: 'TFLN modulator VpiL', category: 'multiphysics', physics: ['electrostatics', 'em-modes'], dimension: '2D',
		evalCases: ['CP-43'], evalClass: ['b'], caseStatus: 'unvalidated', ref: { status: 'fail', date: '2026-12-26', via: 'engine', targets: 'VpiL outside, group index within tolerance (single level)', note: 'against the paper\'s own simulation (CP-43), values in compared.json; the paper does not state its Pockels coefficients, the model uses values derived for 1957 nm' },
		couplings: [{ type: 'electro-optic', from: 'electrostatics', to: 'em-modes' }], tags: ['Pockels', 'lithium niobate', 'MZM', 'VpiL', 'x-cut', '1957 nm'] },
	// two-way (monolithic) couplings
	{ id: 'pzt4-cube', title: 'PZT-4 cube breathing modes (piezo)', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: ['CP-06'], evalClass: ['c'], caseStatus: 'unvalidated', ref: { ...RUN, status: 'pass', targets: '4/4 (two studies, single level)', note: 'short / open breathing modes vs Boucher 1981 measured (CP-06), tol 3 %' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'PZT-4', 'eigenfrequency', 'Ansys VM175'] },
	{ id: 'ln-fbar-2d', title: 'LiNbO3 lateral-field plate resonator (piezo)', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '2D',
		evalCases: [], evalClass: [], ref: { ...RUN, status: 'info', note: 'largest-voltage and piston-like modes vs the thickness-mode closed form' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'BAW', 'lateral field', 'author model inputs'] },
	{ id: 'ln-block-two-strips', title: 'Lithium niobate block with two metal strips', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-27', via: 'engine', note: 'eigenmodes shorted, open, with a capacitor or an inductor, and admittance over frequency; the solver is checked against the one-dimensional plate in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'admittance', 'resonance', 'lumped elements', 'author model inputs'] },
	{ id: 'ln-tilt-mirror', title: 'Lithium niobate tilt mirror', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'tilt per volt, both benders together and against each other, and resonances; the solver is checked against bending of piezoelectric beams with closed form in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'actuator', 'mirror', 'bending', 'resonance', 'author model inputs'] },
	{ id: 'ln-folded-bender', title: 'Folded lithium niobate bender', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'displacement per volt and resonances of 20 arms in series; the solver is checked against bending of piezoelectric beams with closed form in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'actuator', 'bending', 'resonance', 'author model inputs'] },
	{ id: 'surface-wave-two-strips', title: 'Surface wave cell with two strips on lithium niobate', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-27', via: 'engine', note: 'surface wave modes, admittance, power and stress when driven; the solver is checked against surface waves of a coated half space from partial waves in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'admittance', 'surface acoustic wave', 'periodic', 'absorbing layer', 'author model inputs'] },
	{ id: 'plate-cell-two-phases', title: 'Lithium niobate plate cell driven in two phases', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-27', via: 'engine', note: 'modes, admittance, shape and stress when driven; the solver is checked against plate waves from partial waves in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'admittance', 'plate wave', 'periodic', 'transducer', 'author model inputs'] },
	{ id: 'plate-cell-four-phases', title: 'Lithium niobate plate cell driven in four phases', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-27', via: 'engine', note: 'modes, admittance, shape and stress when four phases drive a running wave; the solver is checked against plate waves from partial waves in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'admittance', 'plate wave', 'periodic', 'transducer', 'four-phase drive', 'author model inputs'] },
	{ id: 'ln-shield-cell-1d', title: 'Lithium niobate shield tether, bands along the row', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'design of the author, bands along a row of blocks with sloped walls; the bands of a uniform plate are checked against plate waves from partial waves in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'phononic crystal', 'band structure', 'band gap', 'periodic', 'sloped walls', 'layer stack', 'author model inputs'] },
	{ id: 'ln-shield-cell-2d', title: 'Lithium niobate shield cell, bands in the plane', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'design of the author, bands of a grid of blocks with sloped walls; the bands of a uniform plate are checked against plate waves from partial waves in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'phononic crystal', 'band structure', 'band gap', 'periodic', 'sloped walls', 'layer stack', 'author model inputs'] },
	{ id: 'ln-film-gapped-electrodes', title: 'Lithium niobate film below two hanging electrodes', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'admittance and motion over frequency around the thickness resonance; a film with the field along it is checked against its closed form in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'admittance', 'resonator', 'thickness resonance', 'layer stack', 'author model inputs'] },
	{ id: 'one-way-surface-wave-transducer', title: 'Four-phase transducer that sends surface waves one way', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-27', via: 'engine', note: 'power to each side, admittance and stress over frequency; the solver is checked against the balance of electrical, radiated and lost power in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'admittance', 'surface acoustic wave', 'transducer', 'absorbing layer', 'four-phase drive', 'author model inputs'] },
	{ id: 'plate-wave-transducer', title: 'Four-phase transducer for plate waves', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-27', via: 'engine', note: 'power to each side, admittance and stress over frequency; the solver is checked against the balance of electrical, radiated and lost power in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'lithium niobate', 'admittance', 'plate wave', 'transducer', 'absorbing layer', 'four-phase drive', 'author model inputs'] },
	{ id: 'ln-plate-in-water', title: 'Lithium niobate plate in water as a receiver of sound', category: 'multiphysics', physics: ['elastic', 'electrostatics', 'acoustics'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'open voltage, motion and scattered power over frequency; the solver is checked against a plate between two half spaces of water, spheres in a sound wave and reciprocity in the engine tests' },
		couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }, { type: 'acoustic-structure', from: 'elastic', to: 'acoustics' }], tags: ['piezoelectric', 'lithium niobate', 'water', 'ultrasound', 'scattering', 'incident wave', 'absorbing layer', 'author model inputs'] },
	{ id: 'membrane-air', title: 'Mass-loaded membrane in air (structure-acoustics)', category: 'multiphysics', physics: ['elastic', 'acoustics'], dimension: 'axisym',
		evalCases: [], evalClass: [], ref: { ...RUN, status: 'info', note: 'coupled vs in-vacuo fundamental; uncoupled checks in validation/mp' },
		couplings: [{ type: 'acoustic-structure', from: 'elastic', to: 'acoustics' }], tags: ['acoustic-structure', 'membrane', 'metamaterial', 'axisymmetric', 'author model inputs'] },
	{ id: 'gaas-microdisk-om', title: 'GaAs microdisk optomechanical coupling g0', category: 'multiphysics', physics: ['elastic', 'emw-axisym'], dimension: 'axisym',
		evalCases: [], evalClass: [], ref: { ...RUN_FC, status: 'info', note: 'RBM1 frequency and |g0| x 2 pi vs Baker 2014 Table 3 (FEM, rad/s); checked by engine tests (no eval case)' },
		couplings: [{ type: 'optomechanical', from: 'elastic', to: 'emw-axisym' }], tags: ['optomechanics', 'g0', 'whispering gallery', 'radial breathing mode', 'photoelastic', 'moving boundary', 'GaAs', 'Baker 2014'] },
];
