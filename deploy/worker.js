// SPDX-License-Identifier: GPL-3.0-or-later
// Cloudflare Worker of multiphys.app, and of the former address outside5sigma.com/applied-multiphysics* (DevLog-106). The
// built site travels with the Worker as its static assets (wrangler.toml): Cloudflare answers every file from there without
// running this script, and such requests do not count against the daily limit of Workers. The script runs only for the rest:
//   multiphys.app/previews/banner/ videos  -> bytes of a range (Safari plays no video without; assets alone send 200)
//   multiphys.app/... not a file           -> 404 of the assets
//   outside5sigma.com/applied-multiphysics -> 302 to the same page of multiphys.app, query kept (the browser keeps #...)
//   multiphys.app/applied-multiphysics     -> the same (0.3.19 stood there for some minutes)
//   .../applied-multiphysics/service-worker.js -> a worker that removes itself (see GONE)
//   .../applied-multiphysics/_app/version.json -> the version of the site, so that a page still open there says that a newer one is out
//   anything else the route glob matches (e.g. /applied-multiphysics-notes) -> the zone origin (blog), untouched

const SITE = 'https://multiphys.app', FORMER = 'outside5sigma.com', BASE = '/applied-multiphysics';

// A browser does not follow a redirect for the script of a service worker, so the one stored at the former address would
// stay; before 0.3.16 it showed its stored pages first, and such a visitor would never leave. This one takes its place,
// deletes the files it kept (the blog shares the origin: only names of this site) and goes. Open pages are not reloaded.
const GONE = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
	for (const k of await caches.keys()) if (k.startsWith('amp-web-')) await caches.delete(k);
	await self.registration.unregister();
})()));
`;

/** "bytes=a-b" for a file of n bytes: [first, last], null when absent or not one plain range, 'none' when outside the file */
function rangeOf(/** @type {string | null} */ header, /** @type {number} */ n) {
	const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
	if (!m || (!m[1] && !m[2])) return null;
	const a = m[1] ? Number(m[1]) : Math.max(0, n - Number(m[2])), b = m[1] && m[2] ? Math.min(Number(m[2]), n - 1) : n - 1;
	return a > b ? 'none' : /** @type {[number, number]} */ ([a, b]);
}

export default {
	/**
	 * @param {Request} request
	 * @param {{ ASSETS: { fetch(r: Request): Promise<Response> } }} env
	 * @returns {Promise<Response>}
	 */
	async fetch(request, env) {
		const url = new URL(request.url);
		const below = url.pathname === BASE || url.pathname.startsWith(BASE + '/');
		if (url.hostname === FORMER && !below) return fetch(request);
		if (below) {
			const path = url.pathname.slice(BASE.length) || '/';
			if (path === '/service-worker.js') return new Response(GONE, { headers: { 'content-type': 'text/javascript', 'cache-control': 'no-cache' } });
			if (path === '/_app/version.json') return env.ASSETS.fetch(new Request(SITE + path, { headers: request.headers }));
			return new Response(null, { status: 302, headers: { location: SITE + path + url.search } });
		}
		const res = await env.ASSETS.fetch(request);
		if (request.method !== 'GET' || res.status !== 200 || !/\.(mp4|webm)$/.test(url.pathname)) return res;
		const headers = new Headers(res.headers);
		headers.set('accept-ranges', 'bytes');
		if (!request.headers.has('range')) return new Response(res.body, { status: 200, headers });
		const all = await res.arrayBuffer(), r = rangeOf(request.headers.get('range'), all.byteLength);
		if (r === null) return new Response(all, { status: 200, headers });
		headers.delete('content-length');
		if (r === 'none') { headers.set('content-range', `bytes */${all.byteLength}`); return new Response(null, { status: 416, headers }); }
		headers.set('content-range', `bytes ${r[0]}-${r[1]}/${all.byteLength}`);
		return new Response(all.slice(r[0], r[1] + 1), { status: 206, headers });
	}
};
