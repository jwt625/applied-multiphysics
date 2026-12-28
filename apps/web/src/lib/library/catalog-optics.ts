// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries for resonances of open structures (eigen study of emw-2d with an absorbing layer).
// Shape: CatalogEntry from ./catalog.ts (type-only import). Numbers and references: DevLog-071.

import type { CatalogEntry } from './catalog';

export const CATALOG_OPTICS: CatalogEntry[] = [
	{ id: 'slanted-guide-end', title: 'Slanted, coated end of an optical guide', category: 'optics', physics: ['emw-2d'], dimension: '2D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'direction of the beam against the law of refraction; reflection of a straight end against the formula for a plane wave; three meshes; no evaluation case' },
		tags: ['waveguide', 'facet', 'anti-reflection', 'coating', 'laser chip', 'Snell', 'reflection', 'author model inputs'] },
	{ id: 'wave-billiard-triangle', title: 'Chaotic microwave billiard in a triangle', category: 'rf', physics: ['emw-2d'], dimension: '2D',
		evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'number of modes below a frequency against the formula from area, rim and corners; plain triangle against its closed form; spacings against random matrices; no evaluation case' },
		tags: ['microwave cavity', 'quantum billiard', 'wave chaos', 'level spacing', 'random matrix', 'eigenmodes', 'statistics', 'author model inputs'] },
	{ id: 'open-ring-resonator', title: 'Open ring resonator: resonance and Q (silicon, 2D in-plane model)', category: 'optics', physics: ['emw-2d'], dimension: '2D',
		evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-27', via: 'engine', log: 'logs/open-ring-20261227T0027.log', note: 'frequency and Q against the exact complex roots of the ring, two mesh levels; example dimensions, no evaluation case' },
		tags: ['ring resonator', 'microring', 'Q factor', 'radiation loss', 'complex frequency', 'quasinormal mode', 'whispering gallery', 'PML', 'silicon photonics', '1550 nm'] },
	{ id: 'meep-ring', title: 'Dielectric ring in air: resonances and Q (Meep tutorial)', category: 'optics', physics: ['emw-2d'], dimension: '2D',
		evalCases: ['WO-05'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-12-27', targets: '6/6 gated (3 mesh levels)', via: 'harness', log: 'logs/eval-20261227T002444.jsonl', note: 'angular orders 3, 4 and 5 against the exact complex roots of the ring; Meep tutorial values informative' },
		tags: ['ring resonator', 'Q factor', 'radiation loss', 'complex frequency', 'quasinormal mode', 'PML', 'Meep', 'tutorial'] },
];
