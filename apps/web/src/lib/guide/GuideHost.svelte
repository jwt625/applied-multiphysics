<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// On every page: fetches the guide when this visitor gets one here, after the page has been drawn and is idle.
	import { onMount, untrack, type Component } from 'svelte';
	import { page } from '$app/state';
	import { bench, guide, news } from './bench.svelte';
	import { pageOf, type GuidePage, type GuideState } from './steps';
	import { guideFor } from './store';

	let show = $state.raw<{ Guide: Component<{ start: GuideState; on: GuidePage; onend: (done?: boolean) => void }>; start: GuideState; on: GuidePage } | null>(null);
	let alive = true;
	function look() {
		const on = pageOf(page.route.id, location.search, location.hash), start = guideFor(on);
		if (!start) { show = null; return; }
		const load = () => void import('./Guide.svelte').then((m) => { if (alive) show = { Guide: m.default, start, on }; }, () => { /* no connection: no guide */ });
		if (typeof requestIdleCallback === 'function') requestIdleCallback(load, { timeout: 3000 }); else setTimeout(load, 600);
	}
	onMount(() => { bench.solved = 0; look(); return () => { alive = false; }; });
	$effect(() => { if (guide.again) untrack(look); });
</script>

{#if show}{#key show}<show.Guide start={show.start} on={show.on} onend={(done) => { show = null; if (done) news.ended++; }} />{/key}{/if}
