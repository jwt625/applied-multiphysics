// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries of the semiconductor models (DevLog-069).

import type { CatalogEntry } from './catalog';

export const CATALOG_SEMI: CatalogEntry[] = [
	{ id: 'silicon-diode', title: 'Planar silicon diode', category: 'semiconductor', physics: ['semiconductor'], dimension: '2D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'example values for dimensions, doping and lifetime; the solver is compared with DEVSIM on the strip diode' }, tags: ['diode', 'current', 'capacitance', 'bias sweep', 'silicon'] },
	{ id: 'devsim-diode-1d', title: 'Silicon diode in forward bias', category: 'semiconductor', physics: ['semiconductor'], dimension: '2D', evalCases: ['SC-02'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-12-26', targets: '5/5 gated', via: 'harness', log: 'logs/eval-20261226T234639-summary.md' }, tags: ['DEVSIM', 'diode', 'drift-diffusion', 'current'] },
	{ id: 'pn-junction', title: 'Silicon p-n junction without bias', category: 'semiconductor', physics: ['semiconductor'], dimension: '2D', evalCases: ['SC-01'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-12-26', targets: '2/2 gated (depletion width not compared: the solution has no sharp edge)', via: 'harness', log: 'logs/eval-20261226T234636-summary.md' }, tags: ['junction', 'built-in voltage', 'equilibrium'] },
];
