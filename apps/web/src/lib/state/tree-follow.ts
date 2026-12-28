// SPDX-License-Identifier: GPL-3.0-or-later
// The model tree follows the plot in view (DevLog-095). When a run brings a plot to the front by itself, its node is
// selected as with a click. What a visitor picked during the run stays, and nothing moves while text is typed.
import { datasetStudy } from './study-results.ts';

type O = Record<string, unknown>;
const list = (x: unknown): O[] => (Array.isArray(x) ? (x as O[]) : []);

/** Pointer of the node of what is in view: the plot; without one (the quick view of a field) the solution of the solved
 *  study in the results, else the study; '' for a model without studies. `solved` null: the first study. */
export function nodeInView(data: unknown, plot: string | null, solved: string | null): string {
	const d = data as { studies?: unknown; results?: O } | null, at = (l: unknown, is: (x: O) => boolean, p: string) => { const i = list(l).findIndex((x) => !!x && is(x)); return i < 0 ? '' : `${p}/${i}`; };
	const study = solved ?? list(d?.studies)[0]?.id;
	return (plot && at(d?.results?.plots, (x) => x.id === plot, '/results/plots'))
		|| at(d?.results?.datasets, (x) => x.type === 'solution' && datasetStudy(data, x.id) === study, '/results/datasets')
		|| at(d?.studies, (x) => x.id === study, '/studies');
}

/** The selection when a plot comes into view by itself: null leaves it. A node inside the plot, such as one of its items, stays. */
export function treeFollows(selected: string, node: string, why: { /** the visitor picked a node during the run */ picked: boolean; typing: boolean }): string | null {
	return !node || why.picked || why.typing || selected === node || selected.startsWith(`${node}/`) ? null : node;
}

/** Text is being typed, or a setting has the focus: the settings must not change under it. */
export function isTyping(el: Element | null): boolean {
	return !!el && (el.matches('textarea, [contenteditable=""], [contenteditable="true"], input:not([type=checkbox], [type=radio], [type=range], [type=button])') || (el.matches('select') && !!el.closest('.settings')));
}
