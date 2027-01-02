// SPDX-License-Identifier: GPL-3.0-or-later
// Is the open page older than the site, and how it becomes new as a whole: page, service worker and stored files
// (DevLog-104). NewVersion.svelte asks and shows; here is what can be tested without a page (test/new-version.test.ts).
// Nothing here touches localStorage or IndexedDB: models, settings and what was seen stay.

/** first part of the names of this app's stores of files; other sites of the same origin have their own */
export const STORE = 'amp-web-';
/** the question to the service worker; it answers with its version */
export const ASK_VERSION = 'amp:version';
/** ms between two questions to the server while the page is in front */
export const EVERY = 15 * 60_000;
/** ms: a page that comes back to the front sooner than this after the last question does not ask again */
export const GAP = 60_000;

/** The server has a later version. Versions are the times of the builds; a server that still answers with an older one
 *  (not every machine changes at the same moment) is not news. */
export function isNewer(server: string, mine: string): boolean {
	return /^\d+$/.test(server) && /^\d+$/.test(mine) ? Number(server) > Number(mine) : server !== mine;
}

/** the version on the server, never from a store; null without a connection */
export async function serverVersion(url: string, get: typeof fetch = fetch, limit = 10_000): Promise<string | null> {
	try {
		const r = await get(url, { cache: 'no-store', signal: AbortSignal.timeout(limit) });
		if (!r.ok) return null;
		const v: unknown = ((await r.json()) as { version?: unknown } | null)?.version;
		return typeof v === 'string' && v ? v : null;
	} catch { return null; }
}

/** the version of a service worker; null: no answer, as from every worker before this question existed */
export function workerVersion(w: Pick<ServiceWorker, 'postMessage'> | null | undefined, limit = 1000): Promise<string | null> {
	if (!w) return Promise.resolve(null);
	return new Promise((done) => {
		const c = new MessageChannel(), end = (v: string | null) => { clearTimeout(t); c.port1.close(); done(v); };
		const t = setTimeout(() => end(null), limit);
		c.port1.onmessage = (e: MessageEvent<unknown>) => end(typeof e.data === 'string' ? e.data : null);
		try { w.postMessage(ASK_VERSION, [c.port2]); } catch { end(null); }
	});
}

/** This app's own registration. `scope`: the address of its root, with the slash at the end (scope.ts). The browser answers with
 *  the next wider one when there is none, which may belong to another app of the same origin: that one is not ours to touch. */
export async function ownRegistration(scope: string, sw: Pick<ServiceWorkerContainer, 'getRegistration'> | undefined): Promise<ServiceWorkerRegistration | undefined> {
	const reg = await sw?.getRegistration(scope);
	return reg?.scope === scope ? reg : undefined;
}
/** is this worker the one of this app? */
export const ownWorker = (scope: string, w: Pick<ServiceWorker, 'scriptURL'> | null | undefined): boolean => !!w && w.scriptURL.split(/[?#]/)[0] === `${scope}service-worker.js`;

/** Looks for a newer worker and waits until it is at work. */
export async function renewed(reg: ServiceWorkerRegistration): Promise<void> {
	await reg.update();
	const next = reg.installing ?? reg.waiting;
	if (next) await new Promise<void>((done) => { const look = () => { if (next.state === 'activated' || next.state === 'redundant') done(); }; next.addEventListener('statechange', look); look(); });
}

/** Waits for `work`, but not longer than `limit` ms; a failure of the work is passed on. */
export async function within(work: Promise<void>, limit: number): Promise<void> {
	let t: ReturnType<typeof setTimeout> | undefined;
	try { await Promise.race([work, new Promise<void>((r) => { t = setTimeout(r, limit); })]); } finally { clearTimeout(t); }
}

/** Everything new: the worker is renewed and the stored files of other versions are deleted. A worker that does not get to
 *  version `to` in time is taken away with all its files, so that the next load comes from the server alone and sets up a new one. */
export async function renewAll(to: string, scope: string, sw: Pick<ServiceWorkerContainer, 'getRegistration'> | undefined, stores: Pick<CacheStorage, 'keys' | 'delete'> | undefined, limit = 20_000): Promise<void> {
	let keep = '';
	try {
		const reg = await ownRegistration(scope, sw);
		if (reg) {
			await within(renewed(reg).catch(() => {}), limit);
			if ((await workerVersion(reg.active)) === to) keep = STORE + to; else await reg.unregister();
		}
	} catch { /* a browser that refuses: the page comes from the server anyway */ }
	try { for (const k of (await stores?.keys()) ?? []) if (k.startsWith(STORE) && k !== keep) await stores!.delete(k); } catch { /* storage unavailable */ }
}

/** What this tab remembers: the version it was refreshed for, and the one that was put off. */
export interface Kept { to?: string; later?: string }
export const KEPT_KEY = 'amp-version';
export function parseKept(text: string | null): Kept {
	try { const k = JSON.parse(text ?? '') as Kept | null, s = (x: unknown) => (typeof x === 'string' ? x : undefined); return { to: s(k?.to), later: s(k?.later) }; } catch { return {}; }
}
/** On opening a page. `still`: it was refreshed for a version it does not have: said once, and that version is not offered again. */
export function opened(kept: Kept, mine: string): { still: boolean; kept: Kept } {
	const still = !!kept.to && isNewer(kept.to, mine);
	const later = still ? kept.to : kept.later;
	return { still, kept: later && isNewer(later, mine) ? { later } : {} };
}
/** is this version of the server to be offered? */
export const offers = (server: string | null, mine: string, later: string | undefined): boolean => !!server && isNewer(server, mine) && (!later || isNewer(server, later));
