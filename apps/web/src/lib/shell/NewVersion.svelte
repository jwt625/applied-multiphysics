<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Says that a part of the page is gone, mostly because a new version of the site came out while the page was open, and
	// loads the page again. A changed model is kept by the workbench (own/drafts.svelte.ts, own/store.svelte.ts), which
	// also asks before the page closes when the browser did not keep it.
	import { onMount } from 'svelte';
	import { page, updated } from '$app/state';
	import { CODE_GONE, loadAgain } from './code-gone';
	let why = $state<'' | 'new' | 'lost'>(''), busy = $state(false);
	const bench = $derived(/^\/(workbench|play)/.test(page.route.id ?? ''));
	onMount(() => {
		const gone = async () => { if (why) return; why = 'lost'; if (await updated.check().catch(() => false)) why = 'new'; };
		addEventListener('vite:preloadError', gone);
		addEventListener(CODE_GONE, gone);
		return () => { removeEventListener('vite:preloadError', gone); removeEventListener(CODE_GONE, gone); };
	});
</script>

{#if why}
	<div class="new" role="alert" data-new-version={why}>
		<span>{why === 'new' ? 'A new version of this site is out, and a part of the open page is no longer there.' : 'A part of this page could not be loaded. Is there a connection?'}{bench ? ' Your changes to the model stay; results have to be computed again.' : ''}</span>
		<button type="button" disabled={busy} onclick={() => { busy = true; void loadAgain().finally(() => (busy = false)); }}>{busy ? 'Loading' : 'Load the page again'}</button>
		<button type="button" onclick={() => (why = '')}>Later</button>
	</div>
{/if}

<style>
	.new { position: fixed; z-index: 1000; left: 50%; bottom: 24px; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; width: max-content; max-width: calc(100vw - 24px); padding: 8px 12px; font-size: 12px; color: var(--ink); background: color-mix(in srgb, var(--warn) 14%, var(--surface)); border: 1px solid var(--line-2); }
	button { flex: none; }
	@media (max-width: 760px) { .new { flex-wrap: wrap; bottom: 12px; } }
</style>
