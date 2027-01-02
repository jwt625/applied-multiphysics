// SPDX-License-Identifier: GPL-3.0-or-later
// A new version of the site while a page is open (shell/version.ts): what counts as newer, what is offered, what a refresh
// renews and deletes. In the browser: scripts/version-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASK_VERSION, STORE, isNewer, offers, opened, ownRegistration, ownWorker, parseKept, renewAll, serverVersion, workerVersion } from '../src/lib/shell/version.ts';

const APP = 'https://x.test/app/';
test('newer, offered, and never for ever', () => {
	assert.ok(isNewer('1002', '1001') && !isNewer('1001', '1002') && !isNewer('1001', '1001') && isNewer('b', 'a') && !isNewer('a', 'a'));
	assert.deepEqual([offers(null, '1', undefined), offers('2', '1', undefined), offers('2', '1', '2'), offers('3', '1', '2'), offers('1', '1', undefined)], [false, true, false, true, false]);
	// refreshed for version 2: it is there, or the page is still old, which is said once
	assert.deepEqual(opened({ to: '2' }, '2'), { still: false, kept: {} });
	assert.deepEqual(opened({ to: '2' }, '1'), { still: true, kept: { later: '2' } });
	assert.deepEqual(opened({ later: '2' }, '1'), { still: false, kept: { later: '2' } });
	assert.deepEqual(opened({ later: '2' }, '3'), { still: false, kept: {} });
	assert.deepEqual([parseKept(null), parseKept('x'), parseKept('null'), parseKept('{"to":5,"later":"7"}')].map((k) => [k.to, k.later]), [[undefined, undefined], [undefined, undefined], [undefined, undefined], [undefined, '7']]);
});

test('the server is asked past every store; no answer is silence', async () => {
	const asked: unknown[] = [], reply = (body: string, status = 200) => (async (url: string, o: RequestInit) => { asked.push([url, o.cache]); return new Response(body, { status }); }) as unknown as typeof fetch;
	assert.equal(await serverVersion('/v.json', reply('{"version":"5"}')), '5');
	assert.deepEqual(asked, [['/v.json', 'no-store']]);
	for (const f of [reply('{"version":"5"}', 404), reply('<html>'), reply('null'), reply('{"version":5}'), (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch]) assert.equal(await serverVersion('/v.json', f), null);
});

test('a refresh renews the worker and deletes our older files only', async () => {
	const worker = (v: string | null) => ({ postMessage: (q: unknown, [port]: [MessagePort]) => { assert.equal(q, ASK_VERSION); if (v) port.postMessage(v); } }) as unknown as ServiceWorker;
	assert.equal(await workerVersion(worker('7')), '7');
	assert.equal(await workerVersion(worker(null), 20), null);
	assert.equal(await workerVersion(null), null);
	const run = async (active: ServiceWorker | null, update: () => Promise<void>) => {
		let names = [`${STORE}1`, `${STORE}2`, 'another-site', 'amp-other'], gone = false;
		const reg = { scope: APP, update, installing: null, waiting: null, active, unregister: async () => (gone = true) };
		await renewAll('2', APP, { getRegistration: async () => reg as unknown as ServiceWorkerRegistration }, { keys: async () => names, delete: async (k: string) => { names = names.filter((x) => x !== k); return true; } }, 20);
		return [names, gone];
	};
	assert.deepEqual(await run(worker('2'), async () => {}), [[`${STORE}2`, 'another-site', 'amp-other'], false]);
	// a worker that cannot be renewed, or hangs: away with it and its files
	assert.deepEqual(await run(worker('1'), async () => { throw new Error('404'); }), [['another-site', 'amp-other'], true]);
	assert.deepEqual(await run(worker('1'), () => new Promise(() => {})), [['another-site', 'amp-other'], true]);
	await renewAll('2', APP, undefined, undefined);
});

test('only the registration of this app is renewed or taken away, never one of wider scope', async () => {
	const done: string[] = [], reg = (scope: string) => ({ scope, installing: null, waiting: null, active: { scriptURL: `${scope}service-worker.js`, postMessage: (_: unknown, [port]: [MessagePort]) => { done.push('asked'); port.postMessage('1'); } }, update: async () => { done.push('update'); }, unregister: async () => { done.push('unregister'); return true; } }) as unknown as ServiceWorkerRegistration;
	// as the browser answers: the registration with the longest scope that the address begins with
	const browser = (...all: ServiceWorkerRegistration[]) => ({ getRegistration: async (url = `${APP}workbench/x`) => all.filter((r) => String(url).startsWith(r.scope)).sort((a, b) => b.scope.length - a.scope.length)[0] });
	const own = reg(APP), wider = reg('https://x.test/'), narrower = reg(`${APP}workbench/`);
	let stores = [`${STORE}1`, 'another-site'];
	const files = { keys: async () => stores, delete: async (k: string) => { stores = stores.filter((x) => x !== k); return true; } };
	await renewAll('2', APP, browser(wider), files, 20);
	assert.deepEqual([done.splice(0), stores], [[], ['another-site']]);
	assert.equal(await ownRegistration(APP, browser(wider)), undefined);
	assert.equal(await ownRegistration(APP, browser(wider, own, narrower)), own);
	assert.equal(await ownRegistration(APP, undefined), undefined);
	// an app at the root of its origin
	assert.equal(await ownRegistration('https://x.test/', browser(wider)), wider);
	await renewAll('2', APP, browser(wider, own), files, 20);
	assert.deepEqual(done, ['update', 'asked', 'unregister']);
	assert.deepEqual([own.active, wider.active, null].map((w) => ownWorker(APP, w)), [true, false, false]);
});
