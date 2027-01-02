// SPDX-License-Identifier: GPL-3.0-or-later
// The guide of a first visit: its steps, what moves it on, and who gets it. Pure (test/guide.test.ts); Guide.svelte draws it.
// The state goes from page to page in localStorage; where the browser refuses that, in the name of the tab, which a
// reload and a link keep.

export type StepId = 'welcome' | 'open' | 'compute' | 'result' | 'change' | 'own';
/** `wait`: nothing is shown until a model of the page is solved */
export interface GuideState { at: StepId | 'done'; wait?: boolean }
/** act: the visitor did what the step says; elsewhere: clicked something else; solved: a solution arrived */
export type GuideEvent = 'act' | 'elsewhere' | 'solved' | 'skip';
export const ORDER: readonly StepId[] = ['welcome', 'open', 'compute', 'result', 'change', 'own'];
export const GUIDE_KEY = 'amp-guide';
/** the newest version whose news this visitor has seen (../news/seen.ts) */
export const NEWS_KEY = 'amp-news';
/** the example the second step points to: the first card of the page, 2D, one study, solved in about a second */
export const PICKED = 'sapphire-lens-in-water';

export function next(s: GuideState, e: GuideEvent): GuideState {
	if (s.at === 'done') return s;
	if (e === 'skip') return { at: 'done' };
	if (s.wait) return e === 'solved' ? { at: s.at } : s;
	switch (s.at) {
		case 'welcome': return e === 'solved' ? s : { at: 'open' };
		// what comes next is on another page, or needs a solution: until then the guide is silent
		case 'open': return e === 'solved' ? s : { at: 'compute' };
		case 'compute': return e === 'solved' ? { at: 'result' } : { at: 'result', wait: true };
		case 'result': return e === 'solved' ? s : { at: 'change' };
		// the visitor goes to change a value: no word until that is computed
		case 'change': return e === 'act' ? { at: 'own', wait: true } : { at: 'own' };
		case 'own': return e === 'solved' ? s : { at: 'done' };
	}
}

export type GuidePage = 'examples' | 'model' | 'other';
export function pageOf(route: string | null | undefined, search: string, hash: string): GuidePage {
	if (route === '/') return 'examples';
	return route === '/workbench' && (/[?&](sim|own)=./.test(search) || /(?:^#|&)m=/.test(hash)) ? 'model' : 'other';
}
/** the steps of the examples page */
const early = (s: GuideState): boolean => s.at === 'welcome' || s.at === 'open';
/** the step is shown on this page */
export const shownOn = (s: GuideState | null, page: GuidePage): boolean => !!s && !s.wait && s.at !== 'done' && page === (early(s) ? 'examples' : 'model');

/** Where a page begins. `kept`: the state of before, null on a first visit; `known`: this browser holds settings or models
 *  of the site; `robot`: driven by a script, which gets no guide unless it has set a state itself. */
export function begin(page: GuidePage, kept: GuideState | null, known: boolean, robot: boolean): GuideState | null {
	if (page === 'other' || kept?.at === 'done' || (!kept && (known || robot))) return null;
	const s = kept ?? { at: 'welcome' };
	// a link to a model: the visitor is past the first steps
	if (page === 'model') return early(s) ? { at: 'compute' } : s;
	return early(s) ? s : null;
}

export function parseState(text: string | null | undefined): GuideState | null {
	try {
		const v = JSON.parse(text || 'null') as GuideState | null;
		return v && (v.at === 'done' || ORDER.includes(v.at)) ? { at: v.at, ...(v.wait === true ? { wait: true } : {}) } : null;
	} catch { return null; }
}
/** something of the site is stored here: settings or models of the visitor. All its keys start with "amp" */
export const isKnown = (keys: readonly string[]): boolean => keys.some((k) => /^amp[-.:]/.test(k) && k !== GUIDE_KEY && !k.startsWith(NEWS_KEY));
