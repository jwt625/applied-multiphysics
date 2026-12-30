// SPDX-License-Identifier: GPL-3.0-or-later
// Cloudflare Worker on the route outside5sigma.com/applied-multiphysics* (DevLog-017). The built site travels with the
// Worker as its static assets (wrangler.toml): Cloudflare answers every file from there without running this script, and
// such requests do not count against the daily limit of Workers. The script runs, and counts, only for the rest:
//   /applied-multiphysics                  -> 301 /applied-multiphysics/ (query kept), if the assets have not answered
//   /applied-multiphysics/previews/banner/ videos -> bytes of a range (Safari plays no video without; assets alone send 200)
//   /applied-multiphysics/... not a file   -> 404 of the assets
//   anything else the route glob matches (e.g. /applied-multiphysics-notes) -> the zone origin (blog), untouched

const BASE = '/applied-multiphysics';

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
		if (url.pathname === BASE) return new Response(null, { status: 301, headers: { Location: `${url.origin}${BASE}/${url.search}` } });
		if (!url.pathname.startsWith(BASE + '/')) return fetch(request);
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
