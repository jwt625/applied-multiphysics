// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries of the thick-plate and crystal models (DevLog-072). Shape: CatalogEntry from ./catalog.ts.

import type { CatalogEntry } from './catalog';

export const CATALOG_SOLIDS: CatalogEntry[] = [
	{ id: 'strips-on-sapphire-normal-drive', title: 'Aluminium strips on sapphire, driven along the normal', category: 'structural', physics: ['elastic'], dimension: '2D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'bare surface against the Rayleigh equation; four meshes; three depths of the sapphire; no evaluation case' },
		tags: ['surface acoustic wave', 'sapphire', 'Floquet', 'zone edge', 'GHz', 'driven vibration', 'author model inputs'] },
	{ id: 'nafems-le10', title: 'NAFEMS LE10 thick plate under pressure', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: ['SM-22'], evalClass: ['a'], caseStatus: 'unvalidated', ref: { date: '2026-12-27', status: 'pass', targets: '1/1 gated', via: 'harness', note: '3 mesh levels, extrapolated' },
		tags: ['NAFEMS', 'thick plate', 'pressure', 'layer stack'] },
	{ id: 'fibre-vibration-weight', title: 'Optical fibre with a weight against vibration', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'share of the power of a bending wave that passes the weight against frequency, for both directions of motion; the solver is checked against beam theory of a fibre with a rigid weight in the engine tests' },
		tags: ['vibration isolation', 'optical fibre', 'bending wave', 'transmission', 'absorbing layer', 'author model inputs'] },
	{ id: 'silicon-cantilever-vibration', title: 'Silicon cantilever plate, vibration of a crystal', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'example dimensions; the first frequency agrees with beam theory' },
		tags: ['silicon', 'crystal', 'direction-dependent stiffness', 'vibration', 'cantilever'] },
	{ id: 'surface-wave-cell', title: 'Surface waves of a slab, one periodic cell', category: 'structural', physics: ['elastic'], dimension: '2D',
		evalCases: [], evalClass: [], ref: { status: 'pass', date: '2026-12-27', targets: '10/10 frequencies within 0.01 %', via: 'engine', note: 'Rayleigh-Lamb equation of a free plate; repeated by the tests of the solver' },
		tags: ['surface wave', 'periodic', 'Rayleigh wave', 'Lamb wave', 'band structure', 'eigenfrequency', 'plane strain'] },
	{ id: 'slow-strip-guided-waves', title: 'Guided elastic waves of a heavy strip', category: 'structural', physics: ['elastic'], dimension: '2D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'example with chosen numbers; compared with another finite-element solver, no evaluation case' },
		tags: ['guided wave', 'periodic', 'band structure', 'eigenfrequency', 'plane strain'] },
	{ id: 'beam-with-blocks-bands', title: 'Plastic beam with wide blocks, elastic bands', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'example with chosen numbers; compared with another finite-element solver, no evaluation case. Frequencies up to 3 % too high from the mesh, found with much finer meshes' },
		tags: ['phononic crystal', 'periodic', 'band structure', 'band gap', 'eigenfrequency', 'layer stack'] },
	{ id: 'wave-machine-arms', title: 'Wave machine, arms on a thin spine', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'example with chosen numbers; not compared with a reference. Slowest wave up to 2 % too high from the mesh, found with a finer mesh' },
		tags: ['wave machine', 'torsion wave', 'periodic', 'band structure', 'eigenfrequency', '3D printing', 'layer stack'] },
	{ id: 'wave-machine-meander', title: 'Wave machine, upright meander arms', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'example with chosen numbers; not compared with a reference. Frequencies up to 3 % too high from the mesh, found with finer meshes' },
		tags: ['wave machine', 'periodic', 'band structure', 'eigenfrequency', 'spring', '3D printing', 'layer stack'] },
	{ id: 'wave-ring', title: 'Ring of springy arms, one sector', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'example with chosen numbers; not compared with a reference. Frequencies up to 3 % too high from the mesh, found with finer meshes' },
		tags: ['wave machine', 'cyclic symmetry', 'sector', 'ring', 'eigenfrequency', '3D printing', 'layer stack'] },
];
