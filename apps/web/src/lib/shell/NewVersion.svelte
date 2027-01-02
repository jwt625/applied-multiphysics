<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A new version of the site came out while this page was open: asks whether to refresh. The server is asked when the page
	// comes back to the front, when the connection comes back, when another tab has renewed the service worker, and at a slow
	// interval; never by a hidden page. Waits for the end of a run and until "What is new" is closed. A part of the page that could
	// not be loaded is told at once. A changed model is kept by the workbench (own/drafts.svelte.ts, own/store.svelte.ts), which
	// also asks before the page closes when the browser did not keep it. What is compared and deleted: version.ts.
	import { onMount } from 'svelte';
	import { version } from '$app/env';
	import { asset } from '$app/paths';
	import { page } from '$app/state';
	import { bench, news } from '../guide/bench.svelte';
	import { CODE_GONE, loadAgain } from './code-gone';
	import { appScope } from './scope';
	import { EVERY, GAP, KEPT_KEY, offers, opened, ownRegistration, ownWorker, parseKept, renewAll, renewed, serverVersion, workerVersion, type Kept } from './version';
	/** lost: a part could not be loaded, with `to` because a new version is out; new: only older; still: refreshed, and still older */
	let why = $state<'' | 'new' | 'lost' | 'still'>(''), to = $state(''), busy = $state(false), offline = $state(false);
	const route = $derived(page.route.id ?? ''), results = $derived(route === '/workbench' && bench.solved > 0);
	const shown = $derived(why === 'lost' || (!!why && !bench.busy && !news.open));
	const text = $derived(offline ? 'The site cannot be reached right now.'
		: why === 'still' ? 'This page is still the version from before. Close all tabs of this site and open it again.'
		: why === 'lost' ? `${to ? 'A new version is out, and a part of the open page is no longer there.' : 'A part of this page could not be loaded. Is there a connection?'}${/^\/(workbench|play)/.test(route) ? ' Your changes to the model stay; results have to be computed again.' : ''}`
		: `A new version is out.${results ? ' Your model stays; its results have to be computed again.' : ''}`);

	const ask = () => serverVersion(asset('_app/version.json' as Parameters<typeof asset>[0]));
	// a tab that stores nothing remembers as long as the page is open
	let kept: Kept = {};
	const keep = (k: Kept) => { kept = k; try { if (k.to || k.later) sessionStorage.setItem(KEPT_KEY, JSON.stringify(k)); else sessionStorage.removeItem(KEPT_KEY); } catch { /* storage unavailable */ } };
	let last = Date.now(), asking = false;
	async function check() {
		if (asking || why || document.visibilityState !== 'visible' || !navigator.onLine) return;
		asking = true; last = Date.now();
		try {
			const v = await ask();
			if (!v || why) return;
			if (offers(v, version, kept.later)) { to = v; why = 'new'; return; }
			// the page is new and the worker is not, as in the first seconds after a release: it is renewed without a word,
			// since the page works with either and only pictures could be old
			const reg = v === version ? await ownRegistration(appScope(), navigator.serviceWorker) : undefined;
			if (reg?.active && !reg.installing && (await workerVersion(reg.active)) !== version) await renewed(reg).catch(() => {});
		} catch { /* a browser without workers */ } finally { asking = false; }
	}
	async function refresh() {
		busy = true; offline = false;
		if (why === 'lost' && !to) { await loadAgain(appScope()); setTimeout(() => (busy = false), 4000); return; }
		// without a connection nothing is deleted: the page could not come back
		const v = await ask();
		if (!v) { offline = true; busy = false; return; }
		await renewAll(v, appScope(), navigator.serviceWorker, globalThis.caches);
		keep({ to: v });
		location.reload();
		// still here: the workbench asked about a model that is not stored, and the visitor stayed
		setTimeout(() => { busy = false; }, 4000);
	}
	function later() { if (to) keep({ later: to }); why = ''; offline = false; }
	onMount(() => {
		try { kept = parseKept(sessionStorage.getItem(KEPT_KEY)); } catch { /* storage unavailable */ }
		const o = opened(kept, version);
		keep(o.kept);
		if (o.still) why = 'still';
		const gone = async () => { if (why === 'lost') return; why = 'lost'; to = ''; const v = await ask(); if (offers(v, version, undefined)) to = v!; };
		const front = () => { if (Date.now() - last > GAP) void check(); }, now = () => void check();
		const sw = navigator.serviceWorker as ServiceWorkerContainer | undefined;
		// the first worker of a first visit is no news, nor is that of another app
		const ours = () => ownWorker(appScope(), sw?.controller);
		let had = ours();
		const taken = () => { if (!ours()) return; if (had) void check(); had = true; };
		const timer = setInterval(now, EVERY);
		addEventListener('vite:preloadError', gone); addEventListener(CODE_GONE, gone);
		addEventListener('online', now); addEventListener('pageshow', front); document.addEventListener('visibilitychange', front); sw?.addEventListener('controllerchange', taken);
		return () => { clearInterval(timer); removeEventListener('vite:preloadError', gone); removeEventListener(CODE_GONE, gone); removeEventListener('online', now); removeEventListener('pageshow', front); document.removeEventListener('visibilitychange', front); sw?.removeEventListener('controllerchange', taken); };
	});
</script>

{#if shown}
	<div class="new" role={why === 'lost' ? 'alert' : 'status'} data-new-version={why}>
		<span>{text}</span>
		{#if why === 'still'}<button type="button" onclick={later}>Close</button>
		{:else}
			<button type="button" class="on" disabled={busy} onclick={refresh}>{busy ? 'Loading' : why === 'lost' && !to ? 'Load the page again' : 'Refresh'}</button>
			<button type="button" disabled={busy} onclick={later}>Later</button>
		{/if}
	</div>
{/if}

<style>
	.new { position: fixed; z-index: 1000; left: 50%; bottom: 24px; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; width: max-content; max-width: calc(100vw - 24px); padding: 8px 12px; font-size: 12px; line-height: 16px; color: var(--ink); background: color-mix(in srgb, var(--warn) 14%, var(--surface)); border: 1px solid var(--line-2); }
	button { flex: none; }
	@media (max-width: 760px) { .new { flex-wrap: wrap; bottom: 12px; } }
</style>
