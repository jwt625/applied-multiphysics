// SPDX-License-Identifier: GPL-3.0-or-later
// Where the guide keeps its state, and whether a page needs it at all. Small, because every page loads it; the guide itself
// (Guide.svelte) is fetched only when there is something to show.
import { GUIDE_KEY, begin, isKnown, parseState, type GuidePage, type GuideState } from './steps.ts';

const TAB = `${GUIDE_KEY}:`;
const local = (): Storage | null => { try { const s = window.localStorage; s.getItem(GUIDE_KEY); return s; } catch { return null; } };
export function readGuide(): GuideState | null {
	const kept = parseState(local()?.getItem(GUIDE_KEY));
	return kept ?? (window.name.startsWith(TAB) ? parseState(window.name.slice(TAB.length)) : null);
}
export function writeGuide(s: GuideState): void {
	const text = JSON.stringify(s);
	try { window.localStorage.setItem(GUIDE_KEY, text); if (window.name.startsWith(TAB)) window.name = ''; return; } catch { /* storage unavailable */ }
	if (!window.name || window.name.startsWith(TAB)) window.name = TAB + text;
}
/** the step this page starts with, or null: then nothing more is loaded */
export function guideFor(page: GuidePage): GuideState | null {
	const s = local();
	let keys: string[] = [];
	try { keys = s ? Object.keys(s) : []; } catch { /* storage unavailable */ }
	return begin(page, readGuide(), isKnown(keys), navigator.webdriver === true);
}
