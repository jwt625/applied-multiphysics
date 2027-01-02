// SPDX-License-Identifier: GPL-3.0-or-later
// Unit test of deploy/worker.js with mocked assets and a mocked fetch (DevLog-017). Run: node --test deploy/worker.test.mjs
// How Cloudflare picks between assets and script is checked by deploy/check-local.sh.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const HOST = 'https://multiphys.app';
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

const former = (/** @type {string} */ p) => worker.fetch(new Request('https://outside5sigma.com' + p), env);
for (const [from, to] of [['', '/'], ['/', '/'], ['?sim=kirsch-plate', '/?sim=kirsch-plate'], ['/workbench?sim=a&b=1', '/workbench?sim=a&b=1'], ['/play/kirsch-plate', '/play/kirsch-plate'], ['//other.example/x', '//other.example/x']]) test(`former address ${from || '(bare)'}: to the same page of the new one`, async () => {
	const r = await former('/applied-multiphysics' + from);
	assert.equal(r.status, 302); assert.equal(r.headers.get('location'), HOST + to);
	assert.equal(new URL(r.headers.get('location') ?? '').origin, HOST);
	assert.equal(assets.length + origin.length, 0);
});
test('the former path at the new address leads to the root too', async () => {
	const r = await get('/applied-multiphysics/workbench?sim=a');
	assert.equal(r.status, 302); assert.equal(r.headers.get('location'), HOST + '/workbench?sim=a');
});
test('former address: its service worker is replaced by one that goes, without a redirect', async () => {
	const r = await former('/applied-multiphysics/service-worker.js');
	assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'text/javascript'); assert.match(await r.text(), /unregister\(\)/);
});
test('former address: an open page can still ask for the version', async () => {
	const r = await former('/applied-multiphysics/_app/version.json?t=1');
	assert.equal(r.status, 200); assert.deepEqual(assets, [HOST + '/_app/version.json']); assert.equal(origin.length, 0);
});
test('other paths of the blog go to the blog untouched, never to the assets', async () => {
	const r = await former('/applied-multiphysics-notes');
	assert.equal(await r.text(), 'blog'); assert.equal(origin[0]?.url, 'https://outside5sigma.com/applied-multiphysics-notes'); assert.equal(assets.length, 0);
});
test('a path that is no file keeps the 404 of the assets and never reaches the blog', async () => {
	assert.equal((await get('/nope')).status, 404); assert.equal(origin.length, 0);
});
const VIDEO = '/previews/banner/a.mp4';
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
test('www leads to the same page without www', async () => {
	const r = (await import('./www/worker.js')).default.fetch(new Request('https://www.multiphys.app/workbench?sim=a'));
	assert.equal(r.status, 301); assert.equal(r.headers.get('location'), HOST + '/workbench?sim=a');
});
