// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries of the moisture models (diffusion of water into polymers, swelling). Shape: CatalogEntry from ./catalog.ts.

import type { CatalogEntry } from './catalog';

export const CATALOG_MOISTURE: CatalogEntry[] = [
	{ id: 'package-moisture-warpage', title: 'Moulded package in humid air, uptake and warpage', category: 'packaging', physics: ['moisture', 'elastic'], dimension: '2D',
		evalCases: [], evalClass: [], ref: { status: 'not-run', note: 'example dimensions, no reference for the package; the solver is checked on exact solutions' },
		couplings: [{ type: 'moisture-swelling', from: 'moisture', to: 'elastic' }], tags: ['moisture', 'swelling', 'warpage', 'moulding compound', 'BT laminate', 'transient'] },
];
