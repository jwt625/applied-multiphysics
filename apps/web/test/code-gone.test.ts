// SPDX-License-Identifier: GPL-3.0-or-later
// A script of the page that is gone after a release (shell/code-gone.ts): what counts as such a failure, and that the page
// is loaded again only when the newer service worker is in place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLoadFailure, loadAgain } from '../src/lib/shell/code-gone.ts';

test('only messages about a script that cannot be loaded count', () => {
  for (const m of ['Failed to fetch dynamically imported module: https://x/_app/immutable/a.js', 'error loading dynamically imported module: https://x/a.js', 'Importing a module script failed.']) assert.ok(isLoadFailure(m), m);
  for (const m of ['no 3D mesh', 'unknown name E in the expression', 'worker error']) assert.ok(!isLoadFailure(m), m);
});

const APP = 'https://x.test/app/';
test('the page is loaded again after the new service worker is active, and also without one, without connection or when it hangs', async () => {
  const log: string[] = [], worker = Object.assign(new EventTarget(), { state: 'installing' });
  const reg = { update: async () => { log.push('update'); setTimeout(() => { worker.state = 'activated'; log.push('active'); worker.dispatchEvent(new Event('statechange')); }, 20); }, installing: worker, waiting: null };
  const of = (r: unknown) => ({ getRegistration: async () => r && { scope: APP, ...r } }) as unknown as ServiceWorkerContainer, reload = () => { log.push('reload'); };
  await loadAgain(APP, of(reg), reload);
  assert.deepEqual(log.splice(0), ['update', 'active', 'reload']);
  await loadAgain(APP, of(undefined), reload);
  await loadAgain(APP, of({ update: async () => { throw new Error('offline'); } }), reload);
  await loadAgain(APP, of({ update: () => new Promise(() => {}) }), reload, 30);
  assert.deepEqual(log, ['reload', 'reload', 'reload']);
});

test('a worker of another app with a wider scope is left alone when the page is loaded again', async () => {
  const log: string[] = [], wider = { scope: 'https://x.test/', installing: null, waiting: null, update: async () => { log.push('update'); } };
  await loadAgain(APP, { getRegistration: async () => wider } as unknown as ServiceWorkerContainer, () => { log.push('reload'); });
  assert.deepEqual(log, ['reload']);
});
