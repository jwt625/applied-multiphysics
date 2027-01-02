<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The pages of "What is new": one for each version, from old to new, with its films and the buttons that turn them. Used by
	// the box (News.svelte) and by the About page (Panel.svelte), which put `head` and `rest` where they want them. All pages
	// lie in one place, so nothing changes its size. What keys and fingers do is the business of the two; they call `step`.
	import type { Snippet } from 'svelte';
	import { asset, resolve } from '$app/paths';
	import { page } from '$app/state';
	import Films from '../guide/Films.svelte';
	import { guideAgain } from '../guide/again';
	import type { Entry, Item } from './entries';
	import { pagesOf } from './seen';
	let { entries, live = true, at = $bindable(0), wrap, onturn, onleave }: { /** newest first */ entries: readonly Entry[]; /** films and pictures may be fetched */ live?: boolean; /** the page shown, 0 = the oldest version */ at?: number; wrap: Snippet<[head: Snippet, rest: Snippet]>; /** another page is shown */ onturn?: () => void; /** a link of a page was used */ onleave?: () => void } = $props();
	const pages = $derived(pagesOf(entries)), last = $derived(pages.length - 1);
	let group = $state<HTMLDivElement>();
	function turn(to: number) {
		if (to < 0 || to > last || to === at) return;
		// "Newest" goes away on the last page: the focus stays beside it
		if (to === last && document.activeElement?.matches('.turn .link') && group?.contains(document.activeElement)) group.querySelector('button')?.focus({ preventScroll: true });
		at = to;
		onturn?.();
	}
	/** 1: to the next newer version, -1: back to the older one; at both ends nothing */
	export function step(way: number) { turn(at + way); }
	function go(to: NonNullable<Item['to']>) {
		onleave?.();
		if (!('open' in to)) return;
		if (to.open === 'guide') guideAgain(page.route.id === '/');
		else document.querySelector<HTMLButtonElement>('header [aria-label="Settings"]')?.click();
	}
	/** the stills of the pages beside this one are there when they are opened */
	$effect(() => { if (live) for (const e of [pages[at + 1], pages[at - 1]]) for (const x of e?.items ?? []) if (x.film) new Image().src = asset(`previews/new/${x.film}.webp` as Parameters<typeof asset>[0]); });
</script>

{#snippet head()}<div class="stack">{#each pages as e, k (e.version)}<div class:off={k !== at}><b>{e.title}</b><span class="dim">New in version {e.version}, {e.date}</span></div>{/each}</div>{/snippet}
{#snippet rest()}
	<div class="stack">{#each pages as e, k (e.version)}<div class:off={k !== at}><Films dir="new" rows shown={live && k === at} files={e.items.map((x) => x.film ?? '')}>
		{#snippet text(i)}{@const x = e.items[i]!}<h3>{x.title}</h3><p>{x.text}</p>{#if x.to}{#if 'page' in x.to}<a href={resolve(x.to.page as '/')} data-sveltekit-reload onclick={onleave}>{x.to.name}</a>{:else}<button type="button" class="link" onclick={() => go(x.to!)}>{x.to.name}</button>{/if}{/if}{/snippet}
	</Films></div>{/each}</div>
	<div class="foot">{#if last > 0}<div class="turn" role="group" aria-label="Versions" bind:this={group}>
		<button type="button" aria-label="Older version" aria-disabled={at === 0} onclick={() => step(-1)}>‹</button><span>{at + 1} of {pages.length}</span><button type="button" aria-label="Newer version" aria-disabled={at === last} onclick={() => step(1)}>›</button>
		<button type="button" class="link" class:off={at === last} onclick={() => turn(last)}>Newest</button>
	</div>{/if}<a href="https://github.com/jwt625/applied-multiphysics/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer" onclick={onleave}>All changes</a></div>
{/snippet}
{@render wrap(head, rest)}

<style>
	.dim { color: var(--note-dim); font-size: 12px; }
	h3 { margin: 0; font-size: 14px; line-height: 20px; font-weight: 600; }
	p { margin: 0 0 2px; font-size: 12px; line-height: 16px; color: var(--ink-2); }
	a, .link { font-size: 12px; line-height: 20px; color: var(--accent-tag); }
	.link { height: auto; padding: 0; border: 0; background: none; text-align: left; }
	a:hover, .link:hover { text-decoration: underline; }
	/* as large as the largest page, and the buttons stay under the pointer */
	.stack { display: grid; }
	.stack > div { grid-area: 1 / 1; min-width: 0; }
	.off { visibility: hidden; }
	.foot { display: flex; align-items: center; justify-content: flex-end; min-height: 24px; line-height: 20px; }
	.turn { display: flex; align-items: center; gap: 8px; margin-right: auto; font-size: 12px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
	.turn > button:not(.link) { width: 32px; height: 24px; padding: 0; font-size: 14px; line-height: 20px; }
	.turn > [aria-disabled='true'] { opacity: 0.4; cursor: default; }
	@media (max-width: 760px) { .turn > button:not(.link) { width: 40px; height: 32px; } }
</style>
