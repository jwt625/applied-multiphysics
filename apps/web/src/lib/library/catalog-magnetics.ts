// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries for eddy currents and superconductors (DevLog-070). Shape: CatalogEntry from ./catalog.ts.

import type { CatalogEntry } from './catalog';

const RUN = { date: '2026-12-26', via: 'harness' } as const;

export const CATALOG_MAGNETICS: CatalogEntry[] = [
	{ id: 'two-disc-magnets', title: 'Two attracting disc magnets', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'field and force for permeability 1 against closed forms; force against the change of energy; three meshes; no evaluation case' },
		tags: ['permanent magnet', 'neodymium', 'force', 'remanence', 'author model inputs'] },
	{ id: 'coil-pair-permeable-disc', title: 'Coil pair with a disc between them', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'mutual inductance without the disc against the Maxwell formula; two meshes; no evaluation case' },
		tags: ['mutual inductance', 'coil', 'permeability', 'coupling', 'author model inputs'] },
	{ id: 'loop-beside-line', title: 'Current loop beside a line', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'mutual inductance against the formula for the field of a circle; two meshes; no evaluation case' },
		tags: ['mutual inductance', 'vector potential', 'loop', 'flux line', 'author model inputs'] },
	{ id: 'magnetic-hose', title: 'Magnetic hose', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'ring without tubes against Biot-Savart; flux through the bore constant for ideal walls; four meshes; no evaluation case' },
		tags: ['magnetic hose', 'superconductor', 'permeability', 'field guide', 'metamaterial', 'author model inputs'] },
	{ id: 'shield-can-three-rings', title: 'Magnetic shield can', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'rings in free space against Biot-Savart; decay inside the can against the lowest wave of a tube; four meshes; no evaluation case' },
		tags: ['magnetic shielding', 'permeability', 'coil', 'field lines', 'author model inputs'] },
	{ id: 'coil-current-crowding', title: 'Copper coil, current crowding against frequency', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'example with example dimensions; the solver is checked against exact solutions of a round wire, two parallel wires and foil turns' },
		tags: ['skin effect', 'proximity effect', 'eddy currents', 'coil', 'AC resistance'] },
	{ id: 'eddy-hollow-cylinder', title: 'Hollow cylinder in a 60 Hz field', category: 'em-static', physics: ['magnetostatics'], dimension: '2D', evalCases: ['EM-05'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { ...RUN, status: 'pass', targets: '3/3 gated (+1 info)', log: 'logs/eval-20261226T234238.jsonl' }, tags: ['Ansys VM166', 'eddy currents', 'shielding', 'loss'] },
	{ id: 'micro-coax-superconducting', title: 'Superconducting micro-coax, inductance', category: 'em-static', physics: ['magnetostatics'], dimension: '2D', evalCases: ['EM-61'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { ...RUN, status: 'pass', targets: '2/2 gated on this model', log: 'logs/eval-20261226T234242.jsonl' }, tags: ['Palace', 'coax', 'inductance', 'superconductor', 'penetration depth'] },
	{ id: 'ladder-line-resistance', title: 'Current in a ladder-shaped line', category: 'em-static', physics: ['currents'], dimension: '2D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'two forms of the problem bound the resistance; network of resistors; several meshes; no evaluation case' },
		tags: ['resistance', 'direct current', 'thin film', 'mesh line', 'current sharing', 'author model inputs'] },
];
