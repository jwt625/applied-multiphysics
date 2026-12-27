// SPDX-License-Identifier: GPL-3.0-or-later
// Which library entries and observation tables make one page. Anything not listed gets a page of its own.
export interface PageRule { id: string; name?: string; class?: string; lib?: string[]; tables?: string[] }

export const PAGES: readonly PageRule[] = [
	{ id: 'silicon', lib: ['silicon'], tables: ['silicon', 'optical-silicon'] },
	{ id: 'silicon-amorphous', name: 'Silicon, amorphous', class: 'semiconductor', tables: ['optical-silicon-amorphous'] },
	{ id: 'silicon-dioxide-film', name: 'Silicon dioxide films: thermal oxide and deposited', class: 'dielectric_film', lib: ['sio2-thermal-oxide'], tables: ['sio2-thermal-oxide', 'sio2-pecvd-teos', 'sio2-film-elastic', 'optical-sio2-film'] },
	{ id: 'fused-silica', lib: ['fused-silica'], tables: ['fused-silica', 'optical-fused-silica'] },
	{ id: 'silicon-nitride-film', name: 'Silicon nitride films', class: 'dielectric_film', lib: ['si3n4-lpcvd'], tables: ['si3n4-film', 'optical-si3n4'] },
	{ id: 'copper', name: 'Copper: bulk and plated', lib: ['copper'], tables: ['copper-plated', 'optical-copper'] },
	{ id: 'lithium-niobate', lib: ['linbo3-congruent'], tables: ['linbo3-congruent', 'optical-linbo3'] },
	{ id: 'lithium-tantalate', lib: ['litao3'], tables: ['litao3', 'optical-litao3'] },
	{ id: 'germanium', lib: ['germanium'], tables: ['germanium', 'optical-germanium'] },
	{ id: 'aluminum-nitride', name: 'Aluminum nitride: crystal and films', lib: ['aln'], tables: ['aln'] },
	{ id: 'molybdenum', name: 'Molybdenum: bulk and films', class: 'metal', tables: ['molybdenum'] },
	{ id: 'egg-white', lib: ['egg-white'], tables: ['egg-white'] },
	{ id: 'egg-yolk', lib: ['egg-yolk'], tables: ['egg-yolk'] },
	{ id: 'underfill-fp4526', name: 'Capillary underfill, Henkel Hysol / Loctite FP4526', class: 'polymer', tables: ['underfill-fp4526'] },
];

/** Page of a library entry (`materials/<id>` in a model). */
export const pageOfLib = (libId: string): string => PAGES.find((p) => p.lib?.includes(libId))?.id ?? libId;
