// SPDX-License-Identifier: GPL-3.0-or-later
// Who gets "What is new" by itself. Pure (test/news.test.ts); NewsHost.svelte asks it. The entries are part of the page that
// runs, so an old page kept for use without a connection knows only its own entries, and a stored version never goes down.
import { NEWS_KEY, type GuideState } from '../guide/steps.ts';
import type { Entry } from './entries.ts';

export { NEWS_KEY };
/** visitors from before this box existed count as having seen everything up to here: what came with 0.3.14 was not announced */
export const BEFORE = '0.3.13';
/** x is a later version than y */
export function later(x: string, y: string): boolean {
	const a = x.split('.').map(Number), b = y.split('.').map(Number), i = a.findIndex((v, k) => v !== b[k]);
	return i >= 0 && a[i]! > b[i]!;
}
export const parseSeen = (text: string | null | undefined): string | null => (/^\d+\.\d+\.\d+$/.test(text ?? '') ? text! : null);

/** The entries this visitor has missed, newest first. `seen`: the stored version; `guide`: the stored guide; `known`: settings
 *  or models are stored here; `robot`: driven by a script, which gets the box only with a version it has stored itself. */
export function missed(entries: readonly Entry[], seen: string | null, guide: GuideState | null, known: boolean, robot: boolean): readonly Entry[] {
	if (seen === null) {
		// a first visitor gets the guide before, and this after its last step
		if (robot || (guide ? guide.at !== 'done' : !known)) return [];
		seen = BEFORE;
	}
	return entries.filter((e) => later(e.version, seen!));
}
/** The pages of the box: page 1 is the oldest update that was missed, the last page the newest (owner, 2027-01-01). */
export const pagesOf = (missed: readonly Entry[]): readonly Entry[] => [...missed].reverse();
/** What counts as seen once the box is closed or passed over: the newest entry, never less than before. The version of the site
 *  plays no part: a release without an entry brings no box, and the next entry is still to come. */
export function seenAfter(entries: readonly Entry[], had: string | null): string | null {
	const v = entries[0]?.version ?? null;
	return v && (!had || later(v, had)) ? v : had;
}
/** address and place of "What is new" on the About page */
export const PANEL_ID = 'whats-new';
/** Play runs its picture from the start, and the About page has these pages in itself: the box waits for the next other page */
export const calmPage = (route: string | null | undefined): boolean => !!route && !route.startsWith('/play') && route !== '/about';
