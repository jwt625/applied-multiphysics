<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One example card (DevLog-030): 4:3 preview with geometry / mesh / result views (result default; hovering or
	// clicking a view tab switches), physics icons in coupling order on a plate in its corner, title, result, dimension; the description is in
	// the hover card (library/HoverCard.svelte). The card opens the workbench; heroes get a Play badge.
	import { resolve } from '$app/paths';
	import PhysicsIcons from '../icons/PhysicsIcons.svelte';
	import { resultTag, type CatalogEntry } from '../library/catalog';
	import { abovePlate, defaultView, previewUrl, VIEWS, type PreviewEntry, type View } from './previews';

	let { id, entry, preview, eager = false }: { id: string; entry: CatalogEntry | null; preview: PreviewEntry | null; eager?: boolean } = $props();

	const first = $derived(defaultView(preview));
	let view = $state<View | null>(null);
	const shown = $derived(view && preview?.files[view] ? view : first);
	const file = $derived(shown ? preview?.files[shown] ?? null : null);
	const res = $derived(entry ? resultTag(entry) : null);
	const href = $derived(resolve(`/workbench?sim=${encodeURIComponent(id)}`));
	const viewTip = (v: (typeof VIEWS)[number]) => preview?.files[v.id] ? v.tip : `${v.tip}: ${preview?.missing?.[v.id] ?? 'no image'}`;
</script>

<div class="card" role="group" aria-label={entry?.title ?? id} onpointerleave={() => (view = null)}>
	<a class="hit" {href} data-sveltekit-reload data-model={entry ? id : undefined} data-tip={entry ? undefined : `sims/${id}.yaml (no catalog entry)`}>
		<div class="pv" class:above={abovePlate(id, preview, shown)}>
			{#if file}
				<img src={previewUrl(file)} alt="{entry?.title ?? id}: {VIEWS.find((v) => v.id === shown)?.tip}" width="480" height="360" loading={eager ? 'eager' : 'lazy'} decoding="async" />
			{:else}
				<span class="nopv">no preview</span>
			{/if}
			{#if entry}<span class="plate"><PhysicsIcons physics={entry.physics} couplings={entry.couplings} /></span>{/if}
		</div>
		<div class="ti">{entry?.title ?? id}</div>
		<div class="meta">
			{#if entry && res}
				<span class="tag {res.kind}">{res.text}</span>
				<span class="sp"></span>
				<span class="dm">{entry.dimension}</span>
			{/if}
		</div>
	</a>
	{#if preview}
		<div class="tabs" role="tablist" aria-label="Preview view">
			{#each VIEWS as v}
				<button role="tab" aria-selected={shown === v.id} class:on={shown === v.id} disabled={!preview.files[v.id]} onpointerenter={() => (view = v.id)} onfocus={() => (view = v.id)} onclick={() => (view = v.id)} data-tip={viewTip(v)}>{v.label}</button>
			{/each}
		</div>
	{/if}
	{#if entry?.hero}<a class="play" href={resolve('/play/[sim]', { sim: id })} data-sveltekit-reload data-tip="Play view: drag handles, sliders, live accuracy">Play</a>{/if}
</div>

<style>
	.card { position: relative; background: var(--surface); border: 1px solid var(--line); min-width: 0; }
	.card:hover { border-color: #4a4a44; }
	.hit { display: flex; flex-direction: column; height: 100%; color: var(--ink); }
	.hit:focus-visible { outline: 1px solid var(--accent); outline-offset: -1px; }
	.pv { position: relative; aspect-ratio: 4 / 3; background: var(--bg); border-bottom: 1px solid var(--line); overflow: hidden; }
	.pv img { display: block; width: 100%; height: 100%; object-fit: cover; }
	.pv.above img { height: calc(100% - 26px); object-fit: contain; }
	.plate { position: absolute; right: 3px; bottom: 3px; height: 22px; padding: 0 4px; display: inline-flex; align-items: center; background: rgba(13, 13, 13, 0.86); border: 1px solid var(--line); }
	.nopv { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--na); font-size: 11px; }
	.ti { padding: 4px 6px 0; font-weight: 600; line-height: 16px; overflow: hidden; display: -webkit-box; line-clamp: 2; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
	.meta { margin-top: auto; display: flex; align-items: center; gap: 3px; min-height: 24px; padding: 3px 6px 5px; min-width: 0; white-space: nowrap; }
	.dm { font: 10px var(--mono); color: var(--ink-3); flex: 0 0 auto; }
	.sp { flex: 1 1 auto; }
	.tag { flex: 0 0 auto; font: 10px/14px var(--mono); padding: 1px 4px; background: rgba(143, 140, 134, 0.22); color: var(--ink-2); }
	.tag.pass { background: rgba(47, 168, 79, 0.2); color: #6fd38a; }
	.tag.fail, .tag.error { background: rgba(216, 74, 74, 0.24); color: #f08a8a; }
	.tabs { position: absolute; left: 4px; top: 4px; display: flex; }
	.tabs button { height: 16px; width: 18px; padding: 0; font: 10px var(--mono); background: rgba(13, 13, 13, 0.78); border: 1px solid var(--border); color: var(--ink-2); }
	.tabs button + button { border-left: 0; }
	.tabs button.on { background: #2462b5; border-color: #2462b5; color: #ffffff; }
	.tabs button:disabled { opacity: 0.35; }
	.play { position: absolute; right: 4px; top: 4px; height: 16px; padding: 0 5px; font: 10px/14px var(--mono); background: rgba(13, 13, 13, 0.78); border: 1px solid var(--accent); color: var(--ink); }
	.play:hover { background: #2462b5; }
	/* two cards side by side on the smallest phones: the longest result (35/36 within limits) and the dimension on one line */
	@media (max-width: 380px) { .tag, .dm { letter-spacing: -0.5px; } }
</style>
