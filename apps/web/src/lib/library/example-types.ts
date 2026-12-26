// SPDX-License-Identifier: GPL-3.0-or-later
// Example type of every listed model: what its result is compared with. The only place where the type is stated.
//   - Models checked against measured data (eval/measured records): nothing to fill, the type is read from the record
//     (measured-facts.ts, `pnpm measured`).
//   - Every other model: one line here. Take it from the references of its eval cases (`form`), or, without a case,
//     from the "reference:" text of its sims file; never guess. 'none' when nothing is stated.
// test/filters.test.ts fails when a listed model has no type, or when the line disagrees with the eval cases.

export type ExampleType = 'measured' | 'benchmark' | 'textbook' | 'analytic' | 'paper-sim' | 'solver' | 'none';

export const EXAMPLE_TYPE_INFO: ReadonlyArray<{ id: ExampleType; label: string; tip: string }> = [
	{ id: 'measured', label: 'Measured data', tip: 'Graded against values measured in a published experiment' },
	{ id: 'benchmark', label: 'Published benchmark', tip: 'A problem from a published benchmark or verification set: NAFEMS, Code_Aster, Ansys verification manual, solver comparisons' },
	{ id: 'textbook', label: 'Textbook problem', tip: 'The problem or its solution is taken from a textbook' },
	{ id: 'analytic', label: 'Analytic solution', tip: 'Compared with an exact solution, a formula or calculated bounds' },
	{ id: 'paper-sim', label: 'Published simulation', tip: 'Compared with a simulation published in a paper' },
	{ id: 'solver', label: 'Another solver', tip: 'Compared with another simulation code run on the same problem' },
	{ id: 'none', label: 'No reference', tip: 'This model itself is not graded against a reference; the tooltip of a model says more' },
];

/** `form` of an eval case reference -> type ('benchmark' and 'textbook' can also come from the source a case cites) */
export const TYPE_OF_FORM: Readonly<Record<string, ExampleType>> = { paper_measured: 'measured', benchmark: 'benchmark', closed_form: 'analytic', paper_sim: 'paper-sim', solver_ref: 'solver' };

export const EXAMPLE_TYPES: Readonly<Record<string, readonly ExampleType[]>> = {
	'nafems-t4': ['benchmark', 'analytic'],
	'heat-plate-fin': ['none'],
	'nafems-t3': ['benchmark', 'analytic'],
	'nafems-t2': ['benchmark', 'analytic'],
	'semi-infinite-convection': ['textbook', 'analytic'],
	'kirsch-plate': ['none'],
	'kirsch-exact': ['textbook', 'analytic'],
	'nafems-le1': ['benchmark'],
	'lame-cylinder': ['benchmark', 'analytic'],
	'coax-line': ['textbook', 'analytic'],
	'two-spheres': ['analytic'],
	'helmholtz-em04': ['analytic'],
	'helmholtz-coil': ['none'],
	'coplanar-rings': ['analytic'],
	'cylinder-cavity-axisym': ['textbook', 'analytic'],
	'cylinder-cavity-qd': ['textbook', 'analytic'],
	'cylinder-cavity': ['none'],
	'si-slab-te0': ['analytic'],
	'si-slab-tm0': ['analytic'],
	'si-rib-waveguide': ['paper-sim'],
	'box-acoustics': ['textbook', 'analytic'],
	'poisson-square': ['analytic'],
	'heated-wire': ['benchmark', 'textbook', 'analytic'],
	'micro-coax-lgeom': ['textbook', 'analytic'],
	'cpw-halfspace': ['analytic'],
	'cpw-sapphire': ['textbook', 'analytic'],
	'hadley-rib-wo02': ['paper-sim'],
	'hadley-square-core': ['paper-sim'],
	'hadley-square-hole': ['paper-sim'],
	'si-strip-te0': ['solver'],
	'phc-square-rods-bands': ['solver'],
	'phc-triangular-rods-bands': ['solver'],
	'floquet-slab-oblique': ['textbook', 'analytic'],
	'nafems-t1-hotspot': ['benchmark', 'analytic'],
	'nafems-le11': ['benchmark'],
	'bimetal-strip': ['analytic'],
	'chip-warpage-2d': ['analytic', 'paper-sim'],
	'joule-wire': ['benchmark', 'textbook', 'analytic'],
	'hot-arm-actuator': ['benchmark', 'paper-sim'],
	'si-microheater-to': ['none'],
	'tfln-mzm-eo': ['paper-sim'],
	'pzt4-cube': ['measured', 'benchmark'],
	'ln-fbar-2d': ['analytic'],
	'membrane-air': ['none'],
	'gaas-microdisk-om': ['paper-sim'],
	'si-nanowire-scattering': ['analytic'],
	'pec-post-scattering': ['textbook', 'analytic'],
	'bragg-mirror-ports': ['analytic'],
	'mmi-1x2-splitter': ['solver'],
	'ring-resonator-bus': ['analytic'],
	'acoustic-duct': ['benchmark', 'analytic'],
	'si-grating-coupler-2d': ['analytic', 'paper-sim'],
	'au-air-spp': ['analytic'],
	'leaky-si-wire': ['benchmark', 'solver'],
	'tfln-rib-air': ['solver'],
	'tfln-rib-oxide': ['solver'],
	'si-dc-supermodes': ['solver'],
	'si-wire-bend': ['paper-sim'],
	'si-strip-te0-ng': ['solver'],
	'tfln-mzm-pushpull': ['solver'],
	'si-slot-slab': ['analytic'],
	'sin-strip': ['none'],
	'tsv-stress-axisym': ['analytic'],
	'tsv-stress-3d': ['analytic'],
	'microstrip-rdl': ['analytic'],
	'cpw-si-interposer': ['textbook', 'analytic'],
	'interposer-thermal-3d': ['analytic'],
	'die-warpage-3d': ['analytic'],
	'microstrip-thick': ['analytic', 'solver'],
	'bump-array-thermal': ['analytic'],
	'hybrid-bond-pad': ['analytic'],
	'waveguide-heater-3d': ['analytic'],
	'waveguide-heater-to': ['analytic'],
};

/** Models without a graded comparison, or with a further one that is only reported: said in the tooltip. `see`: the model
 *  that carries the comparison. */
export const EXAMPLE_NOTES: Readonly<Record<string, { see?: string; text?: string }>> = {
	'heat-plate-fin': { see: 'nafems-t4' },
	'kirsch-plate': { see: 'kirsch-exact' },
	'helmholtz-coil': { see: 'helmholtz-em04' },
	'cylinder-cavity': { see: 'cylinder-cavity-axisym' },
	'membrane-air': { text: 'Only the uncoupled membrane and air column were checked against formulas' },
	'sin-strip': { text: 'Group index reported next to a measured value (Munoz et al., Sensors 2017), not graded' },
	'si-microheater-to': { text: 'Half-wave power reported next to a measured value (Wang et al., IEEE Photon. Technol. Lett. 2020), not graded' },
	'tfln-mzm-eo': { text: 'Half-wave voltage also measured in the paper (Pan et al., Opt. Express 2021), not graded' },
};
