// SPDX-License-Identifier: GPL-3.0-or-later
// Pattern from eo-modulator-atlas app/src/service-worker/index.ts at 0546007 (GPL-3.0-or-later). Changes: own cache
// prefix, no on-demand data folders, no redirect workaround (Cloudflare Pages serves pages without redirects).
// One cache per deploy: pages and static files are precached on install, hashed code is stored on first use; the
// previous deploy's cache is kept so a page from it can still load its hashed files.
// Pages come from the network, and from the cache only without a connection. A stored page of the deploy before names
// code files that the host no longer has: whoever had not stored them all (after one visit, or for a part not used
// before) got a page that did not work (2027-01-01).
// Under a base path (BASE_PATH, DevLog-017) every URL comes from resolve / asset, the registration scope is base + '/'
// and requests outside the scope (other paths of the same origin, e.g. the blog) are not handled.
/// <reference lib="webworker" />
import { version } from '$app/env';
import { assets, prerendered } from '$app/manifest';
import { asset, resolve } from '$app/paths';
import { self as sw } from '$app/service-worker';
import { ASK_VERSION, STORE as PREFIX } from '../lib/shell/version.ts';

const CACHE = PREFIX + version;
const SCOPE = new URL(sw.registration.scope).pathname;
// landing previews (static/previews, DevLog-030) are not precached: stored in this deploy's cache on first view
const preview = (path: string) => path.includes('/previews/');
// the Materials tab (pages and data files, several MB) stays out of the first load: fetched when opened
const atlas = (path: string) => /^\/?(materials|data)(\/|$)/.test(path);
const PRECACHE = [...prerendered.filter((f) => !atlas(f.path)).map((f) => resolve(f.path as '/')), ...assets.map((f) => asset(f.path)).filter((p) => !p.endsWith('/_headers') && !preview(p))];
const hashed = (path: string) => path.includes('/_app/immutable/');
// a card picture with the state of its model in the query stays right across deploys (landing/previews.ts previewUrl)
const lasting = (url: URL) => hashed(url.pathname) || (preview(url.pathname) && url.searchParams.has('v'));
// one key per page: trailing slash dropped, except the scope root (/ or base + '/'), so every key lies under the scope
const pageKey = (url: URL) => url.origin + (url.pathname === SCOPE ? SCOPE : url.pathname.replace(/\/$/, '') || '/');

sw.addEventListener('install', (e) => {
	e.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			await Promise.all(
				PRECACHE.map(async (p) => {
					const res = await fetch(p, { cache: 'reload' });
					if (!res.ok) throw new Error(`${p}: HTTP ${res.status}`);
					await cache.put(pageKey(new URL(p, location.origin)), res);
				})
			);
			await sw.skipWaiting();
		})()
	);
});

sw.addEventListener('activate', (e) => {
	e.waitUntil(
		(async () => {
			const mine = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE).sort();
			for (const k of mine.slice(0, -1)) await caches.delete(k);
			await sw.clients.claim();
		})()
	);
});

async function respond(e: FetchEvent, url: URL): Promise<Response> {
	const key = e.request.mode === 'navigate' ? pageKey(url) : url.href;
	const cache = await caches.open(CACHE).catch(() => null);
	if (e.request.mode === 'navigate') {
		try { return await fetch(e.request); } catch (err) { const stored = await cache?.match(key); if (stored) return stored; throw err; }
	}
	const hit = await cache?.match(key);
	if (hit) return hit;
	if (lasting(url)) {
		const old = await caches.match(key);
		if (old) {
			if (cache) e.waitUntil(cache.put(key, old.clone()).catch(() => {}));
			return old;
		}
	}
	const res = await fetch(e.request);
	// a host may answer with a page where a script is gone: that is not the script
	if (res.ok && !res.headers.get('content-type')?.startsWith('text/html') && cache && (hashed(url.pathname) || preview(url.pathname))) e.waitUntil(cache.put(key, res.clone()).catch(() => {}));
	return res;
}

// a page asks whether this worker is as new as itself (lib/shell/version.ts)
sw.addEventListener('message', (e) => { if (e.data === ASK_VERSION) e.ports[0]?.postMessage(version); });

sw.addEventListener('fetch', (e) => {
	const url = new URL(e.request.url);
	if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return;
	e.respondWith(respond(e, url));
});
