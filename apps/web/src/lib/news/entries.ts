// SPDX-License-Identifier: GPL-3.0-or-later
// What is new, for visitors: one entry per version that brought something they can use, newest first, and one page each in
// News.svelte. Every release brings its entry; one that only repairs something has a short text and no film.
// Films: static/previews/new/<film>.mp4 with its still <film>.webp, 640 x 480, up to three where there is something to see. They
// are loaded when the page of their version is opened. test/news.test.ts holds the limits.

export interface Item {
	title: string;
	/** one plain sentence or two */
	text: string;
	/** words of the section of this version in CHANGELOG.md that say the same; not shown */
	log: string;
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
		version: '0.3.18', date: '2027-01-01', title: 'Refresh when a new version is out',
		short: 'The page says when a new version is out. What is new has a page for every version.',
		items: [
			{ title: 'Refresh to the new version', text: 'A page left open says when a new version is out. Refresh brings all of it; models and settings stay.', log: 'a page that stays open says when a new version of the site is out', film: 'refresh' },
			{ title: 'Every version you missed', text: 'Each version has a page here. Turn them with the buttons, the arrow keys or a swipe.', log: '"What is new" has a page for every version you have missed', film: 'pages' },
		],
	},
	{
		version: '0.3.17', date: '2027-01-01', title: 'Formulas that move, one name for each result',
		short: 'Plots of formulas move over the period, and a complex result has one name.',
		items: [
			{ title: 'Formulas that move', text: 'Animate now works for formulas. Here the pressure in a sapphire lens, from its three normal stresses.', log: 'the animation over the phase works for formulas, such as the pressure in a solid', film: 'formula', to: { name: 'Open this model', page: '/workbench?sim=sapphire-lens-in-water' } },
			{ title: 'Products move too', text: 'Squares, products and ratios of fields move as well. Here the square of a field, as it runs outwards.', log: 'Products, squares and ratios are computed from the real fields at 32 instants of the period', film: 'products', to: { name: 'Open this model', page: '/workbench?sim=coax-to-round-flat-guide' } },
			{ title: 'One name for each result', text: 'solid.sxx is one name, no longer two for the real and the imaginary part. A plot draws the real part.', log: 'a complex result is one quantity, such as `solid.sxx`, `solid.u.x` or `ac.p`, and no longer two entries for its real and imaginary part', film: 'names' },
		],
	},
	{
		version: '0.3.16', date: '2027-01-01', title: 'The first visit after an update works',
		short: 'The first visit after an update shows the new version.',
		items: [
			{ title: 'New pages at once', text: 'After an update the site showed the page from the visit before once more. It now shows the new one.', log: 'on the first visit after an update the site showed the page stored from the visit before' },
		],
	},
	{
		version: '0.3.15', date: '2027-01-01', title: 'Faster sweeps, and your own memory limit',
		short: 'Antenna sweeps 2.1 to 5 times as fast, and a memory limit of your own.',
		items: [
			{ title: 'Faster sweeps', text: 'Frequency sweeps of 3D antennas and waveguides are 2.1 to 5 times as fast.', log: 'Frequency sweeps of 3D antennas, launchers and waveguides are 2.1 to 5 times as fast', film: 'sweep', to: { name: 'Open this model', page: '/workbench?sim=coax-to-round-flat-guide' } },
			{ title: 'Memory for solving', text: 'Set how much the page may use. Where it can tell that a run needs more, it asks first.', log: 'where the program can estimate that a run needs more memory than the limit, it asks', film: 'memory', to: { name: 'Open the settings', open: 'settings' } },
		],
	},
	{
		version: '0.3.14', date: '2027-01-01', title: 'A guide, help and settings on every page',
		short: 'A guide for the first steps, help and settings on every page.',
		items: [
			{ title: 'A guide', text: 'A short guide shows the first steps.', log: 'a short guide on the first visit', film: 'guide', to: { name: 'Show the guide', open: 'guide' } },
			{ title: 'Help', text: 'Mouse, touch and keys are explained behind the ? on every page.', log: 'help in the header of every page', film: 'help' },
			{ title: 'Settings', text: 'Settings of the whole app are in the header of every page.', log: 'settings of the whole app in the header of every page', film: 'settings', to: { name: 'Open the settings', open: 'settings' } },
		],
	},
];
