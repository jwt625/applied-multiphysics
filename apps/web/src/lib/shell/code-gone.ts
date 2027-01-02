// SPDX-License-Identifier: GPL-3.0-or-later
// A part of the page's code that cannot be loaded: the page was open while a new version of the site came out, and the file
// of the old version is gone (or there is no connection). Whoever notices says so here; NewVersion.svelte tells the visitor.
// Vite reports a failed import of the page itself (vite:preloadError); workers have to be watched.
import { ownRegistration, renewed, within } from './version.ts';

export const CODE_GONE = 'amp:code-gone';
const tell = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(CODE_GONE)); };

/** messages of Chrome, Firefox and Safari for a script that cannot be loaded */
export const isLoadFailure = (message: string): boolean => /dynamically imported module|importing a module script failed/i.test(message);
/** An error text that came from a worker: was it a missing script? */
export function noteFailure(message: string): boolean { const gone = isLoadFailure(message); if (gone) tell(); return gone; }

/** Watch a worker whose script may be gone: such an error event has no message. */
export function watchCode<T extends Pick<Worker, 'addEventListener'>>(w: T): T {
	w.addEventListener('error', (e) => { if (!(e as ErrorEvent).message) tell(); });
	return w;
}

/** Load the page again, in the newest version: the service worker may still hand out the old page, so it is renewed first. */
export async function loadAgain(scope: string, sw: ServiceWorkerContainer | undefined = navigator.serviceWorker, reload: () => void = () => location.reload(), limit = 15000): Promise<void> {
	try {
		const reg = await ownRegistration(scope, sw);
		if (reg) await within(renewed(reg), limit);
	} catch { /* no connection, or a browser that refuses: load what there is */ }
	reload();
}
