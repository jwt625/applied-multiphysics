// SPDX-License-Identifier: GPL-3.0-or-later
// www.multiphys.app -> the same page of multiphys.app, query kept. A Worker of its own: the one of the site answers files
// before its script runs, on every host name.
export default {
	/** @param {Request} request */
	fetch(request) {
		const url = new URL(request.url);
		return new Response(null, { status: 301, headers: { location: `https://multiphys.app${url.pathname}${url.search}` } });
	}
};
