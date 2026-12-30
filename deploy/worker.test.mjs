// SPDX-License-Identifier: GPL-3.0-or-later
// Unit test of deploy/worker.js with mocked assets and a mocked fetch (DevLog-017). Run: node --test deploy/worker.test.mjs
// How Cloudflare picks between assets and script is checked by deploy/check-local.sh.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const HOST = 'https://outside5sigma.com';
const POLICY = { 'cross-origin-resource-policy': 'same-origin', 'cache-control': 'public, max-age=604800' };
/** @type {string[]} */ let assets;
/** @type {Request[]} */ let origin;
const env = { ASSETS: { fetch: async (/** @type {Request} */ r) => {
	assets.push(r.url);
	return r.url.includes('nope') ? new Response(null, { status: 404 }) : new Response('0123456789', { status: 200, headers: { ...POLICY, 'content-length': '10' } });
} } };
const real = globalThis.fetch;
beforeEach(() => { assets = []; origin = []; globalThis.fetch = async (r) => { origin.push(/** @type {Request} */ (r)); return new Response('blog'); }; });
afterEach(() => { globalThis.fetch = real; });
const get = (/** @type {string} */ p, /** @type {Record<string, string>} */ headers = {}) => worker.fetch(new Request(HOST + p, { headers }), env);

test('without the final slash: 301 to it, query kept', async () => {
	const r = await get('/applied-multiphysics?sim=kirsch-plate');
	assert.equal(r.status, 301); assert.equal(r.headers.get('location'), `${HOST}/applied-multiphysics/?sim=kirsch-plate`);
	assert.equal(assets.length + origin.length, 0);
});
test('other paths of the blog go to the blog untouched, never to the assets', async () => {
	const r = await get('/applied-multiphysics-notes');
	assert.equal(await r.text(), 'blog'); assert.equal(origin[0]?.url, `${HOST}/applied-multiphysics-notes`); assert.equal(assets.length, 0);
});
test('a path below the base that is no file keeps the 404 of the assets and never reaches the blog', async () => {
	assert.equal((await get('/applied-multiphysics/nope')).status, 404); assert.equal(origin.length, 0);
});
const VIDEO = '/applied-multiphysics/previews/banner/a.mp4';
test('video: whole, with word that ranges are possible', async () => {
	const r = await get(VIDEO);
	assert.equal(r.status, 200); assert.equal(r.headers.get('accept-ranges'), 'bytes'); assert.equal(await r.text(), '0123456789');
});
for (const [range, text, said] of [['bytes=0-3', '0123', '0-3'], ['bytes=4-', '456789', '4-9'], ['bytes=-2', '89', '8-9'], ['bytes=8-99', '89', '8-9']]) test(`video: ${range}`, async () => {
	const r = await get(VIDEO, { range: /** @type {string} */ (range) });
	assert.equal(r.status, 206); assert.equal(r.headers.get('content-range'), `bytes ${said}/10`); assert.equal(await r.text(), text);
	assert.equal(r.headers.get('cross-origin-resource-policy'), 'same-origin');
});
test('video: a range outside the file is 416, an unknown form gives the whole file', async () => {
	const r = await get(VIDEO, { range: 'bytes=10-' });
	assert.equal(r.status, 416); assert.equal(r.headers.get('content-range'), 'bytes */10');
	assert.equal((await get(VIDEO, { range: 'bytes=0-1,4-5' })).status, 200);
});
