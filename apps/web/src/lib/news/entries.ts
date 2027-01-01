// SPDX-License-Identifier: GPL-3.0-or-later
// What is new, for visitors: one entry per version that brought something they can use, newest first. News.svelte shows the
// newest in full and older ones, where somebody missed them, by their titles. A version with corrections only gets none.
// Films: static/previews/new/<film>.mp4 with its still <film>.webp, 640 x 480, of the newest entry only; what an older entry
// had is removed. test/news.test.ts holds the limits.

export interface Item {
	title: string;
	/** one plain sentence or two */
	text: string;
	film?: string;
	/** a page of the site, or a box of the page that is open; it closes the popup */
	to?: { name: string } & ({ page: string } | { open: 'settings' | 'guide' });
}
export interface Entry {
	version: string;
	date: string;
	title: string;
	/** for the first step of the guide: one or two short lines after the word "New" */
	short: string;
	/** at most three */
	items: readonly Item[];
}

export const ENTRIES: readonly Entry[] = [
	{
		version: '0.3.15', date: '2027-01-01', title: 'Faster sweeps, and your own memory limit',
		short: 'Antenna sweeps 2.1 to 5 times as fast, a memory limit, help on every page.',
		items: [
			{ title: 'Faster sweeps', text: 'Frequency sweeps of 3D antennas and waveguides are 2.1 to 5 times as fast.', film: 'sweep', to: { name: 'Open this model', page: '/workbench?sim=coax-to-round-flat-guide' } },
			{ title: 'Memory for solving', text: 'Set how much the page may use. Where it can tell that a run needs more, it asks first.', film: 'memory', to: { name: 'Open the settings', open: 'settings' } },
			{ title: 'A guide and help', text: 'A short guide shows the first steps. Help is behind the ? on every page.', film: 'guide', to: { name: 'Show the guide', open: 'guide' } },
		],
	},
];
