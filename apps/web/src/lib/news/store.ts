// SPDX-License-Identifier: GPL-3.0-or-later
// The newest version this visitor has seen, kept in the browser.
import { ENTRIES, type Entry } from './entries';
import { NEWS_KEY, later, missed, parseSeen } from './seen';
import { isKnown } from '../guide/steps';
import { readGuide } from '../guide/store';

/** where the browser stores nothing it holds as long as the page */
let here: string | null = null;
export function readSeen(): string | null {
	let kept: string | null = null;
	try { kept = parseSeen(localStorage.getItem(NEWS_KEY)); } catch { /* storage unavailable */ }
	return here && (!kept || later(here, kept)) ? here : kept;
}
/** everything this page knows of has been seen; true when the browser keeps that */
export function markSeen(): boolean {
	const v = ENTRIES[0]?.version, had = readSeen();
	if (!v) return false;
	if (!had || later(v, had)) here = v;
	try { const k = parseSeen(localStorage.getItem(NEWS_KEY)); if (!k || later(v, k)) localStorage.setItem(NEWS_KEY, v); return true; } catch { return false; }
}
/** It went before anybody could read it: it comes once more, and then counts as seen. */
export function notRead(): void {
	const v = ENTRIES[0]?.version, once = `${NEWS_KEY}-once`;
	try { if (!v || localStorage.getItem(once) === v) { markSeen(); return; } localStorage.setItem(once, v); } catch { markSeen(); }
}
/** a box that comes by itself must be able to stay away afterwards */
function keeps(): boolean {
	try { const t = `${NEWS_KEY}-try`; localStorage.setItem(t, '1'); localStorage.removeItem(t); return true; } catch { return false; }
}
/** `ended`: the last step of the guide was done on this page */
export function missedHere(ended: boolean): readonly Entry[] {
	if (!ended && !keeps()) return [];
	let keys: string[] = [];
	try { keys = Object.keys(localStorage); } catch { /* storage unavailable */ }
	return missed(ENTRIES, readSeen(), readGuide(), isKnown(keys), navigator.webdriver === true);
}
