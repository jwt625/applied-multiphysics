// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries of the thick-plate and crystal models (DevLog-072). Shape: CatalogEntry from ./catalog.ts.

import type { CatalogEntry } from './catalog';

export const CATALOG_SOLIDS: CatalogEntry[] = [
	{ id: 'nafems-le10', title: 'NAFEMS LE10 thick plate under pressure', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: ['SM-22'], evalClass: ['a'], caseStatus: 'unvalidated', ref: { date: '2026-12-27', status: 'pass', targets: '1/1 gated', via: 'harness', note: '3 mesh levels, extrapolated' },
		tags: ['NAFEMS', 'thick plate', 'pressure', 'layer stack'] },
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
];
