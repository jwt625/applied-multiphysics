<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Landing page (DevLog-030, after the gdsjam example gallery in this project's style): search and filters
	// (library/FilterBar.svelte, kept in the URL query), the examples grouped by category (Multiphysics first), one card per sims file with geometry / mesh /
	// result previews; a section shows one row of cards until it is expanded, and all matches of a search or filter. Same entry set as the workbench library picker. Beside them the tree of the same sections and
	// examples (library/ExampleTree.svelte): it scrolls the page, it opens nothing.
	import { flushSync, onMount, tick } from 'svelte';
	import Tip from '../ui/Tip.svelte';
	import TopBar from '../ui/TopBar.svelte';
	import { HEROES } from './banner';
	import Banner from './Banner.svelte';
	import Hero from './Hero.svelte';
	import { heroPlace } from './hero-layout';
	import { moving } from './moving.svelte';
	import Card from './Card.svelte';
	import SectionIcon from '../icons/SectionIcon.svelte';
	import HoverCard from '../library/HoverCard.svelte';
	import { afterNavigate, beforeNavigate, replaceState } from '$app/navigation';
	import { LISTED_ENTRIES, libraryFor, listedIds, withMeasured } from '../library/catalog';
	import FilterBar from '../library/FilterBar.svelte';
	import { anyFilter, fromParams, noFilters, toParams, type FilterState } from '../library/filters';
	import { cardAnchor, exampleGroups, sectionAnchor, type ExampleGroup } from '../library/groups';
	import { examples as side } from '../library/side.svelte';
	import ExampleTree from '../library/ExampleTree.svelte';
	import FoldTitle from '../ui/FoldTitle.svelte';
	import { foldInPlace, heldRoom } from '../ui/hold';
	import SidePanel from '../ui/SidePanel.svelte';
	import TreeButton from '../atlas/TreeButton.svelte';
	import { SIM_IDS } from '../sims';
	import { previewOf } from './previews';
	import type { MeasuredSummary } from '../measured/record';

	let { measured, studies, banner }: { /** description of each model shown large (prerendered) */ banner: Record<string, string>; /** outcome per model from the result records (prerendered) */ measured: Record<string, MeasuredSummary>; /** study types per model (prerendered) */ studies: Record<string, string[]> } = $props();

	// Same listing rule as the workbench picker (library/catalog.ts HIDDEN_ANALOGS)
	// svelte-ignore state_referenced_locally (prerendered data, never changes on the page)
	const lib = libraryFor(listedIds(SIM_IDS), withMeasured(LISTED_ENTRIES, measured).map((e) => ({ ...e, studies: studies[e.id] })));
	const total = lib.entries.length + lib.uncatalogued.length;

	let query = $state('');
	let filters = $state.raw<FilterState>(noFilters());
	let search = $state<HTMLInputElement>();

	const groups = $derived(exampleGroups(lib, query, filters));
	const shown = $derived(groups.reduce((n, g) => n + g.items.length, 0));

	/** a search or filter is set */
	const narrowed = $derived(!!query.trim() || anyFilter(filters));
	const folded = $derived((id: string) => side.folds.is(id, narrowed));
	$effect(() => { void query; void filters; side.folds.calm(); });
	function fold(id: string, title: HTMLElement) {
		foldInPlace(view!, title, () => side.folds.set(id, !folded(id), narrowed));
		spy();
	}

	/** cards in one row, read from the grid itself; 0 until the page runs, then `.one` alone cuts the grid to a row */
	let cols = $state(0);
	let probe = $state<HTMLElement>();
	let probeW = $state(0);
	const count = () => { if (probe) cols = getComputedStyle(probe).gridTemplateColumns.split(' ').length; };
	$effect(() => { void probeW; count(); });
	const oneRow = $derived((id: string) => !narrowed && !side.all.is(id));
	/** the model shown large, its place, and the cards in their order; a search or a filter shows plain cards */
	const parts = $derived((g: ExampleGroup) => {
		const hero = narrowed ? undefined : g.items.find((e) => HEROES.has(e.id)), cards = hero ? g.items.filter((e) => e !== hero) : g.items;
		const place = hero ? heroPlace(cols, cards.length) : null;
		return { hero, place, cards, /** cards shown until the section is expanded */ first: place ? place.cards : cols };
	});
	function expand(id: string, section: HTMLElement) {
		const more = oneRow(id), title = section.querySelector<HTMLElement>('h2')!;
		foldInPlace(view!, title, () => side.all.set(id, more));
		// collapsed from the end of a long section: back to its title
		const above = view!.getBoundingClientRect().top + barH + 8 - title.getBoundingClientRect().top;
		if (!more && above > 0) view!.scrollTop -= above;
		spy();
	}

	function clear() { query = ''; filters = noFilters(); search?.focus(); }

	/** the page is prerendered without a query: a filtered link is read after mount, then the address follows the filters */
	let ready = $state(false);
	$effect(() => {
		const p = toParams(query, filters);
		if (!ready) return;
		const u = new URL(location.href), text = toParams(query, filters, u.searchParams).toString().replaceAll('%2C', ',');
		if (text === u.search.slice(1) || (!p.size && !u.search)) return;
		const t = setTimeout(() => replaceState(`${u.pathname}${text ? `?${text}` : ''}${u.hash}`, {}), 200);
		return () => clearTimeout(t);
	});

	// --- the tree: where the page is, and moving it
	let view = $state<HTMLElement>();
	let barH = $state(37);
	let current = $state('');
	/** section open at the start */
	let start = $state('');
	let marked = $state('');
	/** section a click in the tree went to: it stays marked until the visitor scrolls, also when it is too short to reach the top */
	let gone = '';
	let unmark = 0;
	const AT = 'amp-examples-at';

	function spy() {
		if (!view) return;
		const all = [...view.querySelectorAll<HTMLElement>('main > section')].map((e) => ({ id: e.dataset.section!, top: e.getBoundingClientRect().top }));
		if (gone && all.some((x) => x.id === gone)) { current = gone; return; }
		const line = view.getBoundingClientRect().top + barH + 60;
		const end = view.scrollTop > 0 && !heldRoom(view) && view.scrollTop + view.clientHeight >= view.scrollHeight - 2;
		current = (end ? all.at(-1) : (all.findLast((x) => x.top <= line) ?? all[0]))?.id ?? '';
	}
	const freed = () => { gone = ''; };
	/** scrolls to the heading of a section or to a card, which is marked for a moment; a folded section opens, one with the card beyond its row expands */
	function go(section: string, example?: string, jump = false) {
		if (folded(section)) flushSync(() => side.folds.set(section, false, narrowed));
		const g = groups.find((x) => x.id === section), p = g && parts(g);
		if (example && oneRow(section) && p && p.cards.findIndex((e) => e.id === example) >= p.first) flushSync(() => side.all.set(section, true));
		const el = document.getElementById(example ? cardAnchor(example) : sectionAnchor(section));
		if (!view || !el) return;
		const r = el.getBoundingClientRect(), v = view.getBoundingClientRect(), room = v.height - barH - r.height;
		gone = current = section;
		view.scrollTo({ top: view.scrollTop + r.top - v.top - barH - (example ? Math.max(8, room / 2) : 8), behavior: jump || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
		clearTimeout(unmark);
		marked = example ?? '';
		if (example) unmark = window.setTimeout(() => (marked = ''), 1800);
		// on a phone the panel covers the card: it closes and hands the focus on. A section leaves it open, the next click may be an example
		if ((side.over && example) || jump) { side.over = false; el.querySelector<HTMLElement>('a.hit')?.focus({ preventScroll: true }); if (!example) el.focus({ preventScroll: true }); }
	}
	$effect(() => { void groups; void tick().then(spy); });

	const save = () => { try { if (view) sessionStorage.setItem(AT, JSON.stringify({ top: view.scrollTop, search: location.search })); } catch { /* storage unavailable */ } };
	beforeNavigate(save);
	afterNavigate(async (nav) => {
		await tick();
		// the panel has just got the width of the last visit: the rows are laid out for it before the page is scrolled
		count();
		await tick();
		const hash = location.hash.slice(1), g = groups.find((x) => sectionAnchor(x.id) === hash || x.items.some((e) => cardAnchor(e.id) === hash));
		if (g) {
			go(g.id, g.items.find((e) => cardAnchor(e.id) === hash)?.id, true);
			replaceState(`${location.pathname}${location.search}`, {});
		} else {
			// back from a model, or the same page again: where the visitor was
			const type = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
			const ref = document.referrer.startsWith(location.origin) ? new URL(document.referrer).pathname : '';
			if (nav.type !== 'enter' || type === 'back_forward' || type === 'reload' || (ref && ref !== location.pathname)) try {
				const at = JSON.parse(sessionStorage.getItem(AT) ?? 'null') as { top: number; search: string } | null;
				if (at && at.search === location.search) view?.scrollTo({ top: at.top, behavior: 'instant' });
			} catch { /* storage unavailable */ }
			spy();
		}
		start = current;
	});

	onMount(() => {
		side.restore();
		const still = moving.watch();
		// text typed before the page started counts, also over the one of the link
		const typed = search?.value ?? '';
		({ query, filters } = fromParams(new URLSearchParams(location.search)));
		if (typed) query = typed;
		ready = true;
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement | null;
			const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
			if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); search?.focus(); search?.select(); }
			else if (e.key === 'Escape' && t === search) { if (query) query = ''; else search?.blur(); }
		};
		window.addEventListener('keydown', key);
		window.addEventListener('pagehide', save);
		return () => { still(); clearTimeout(unmark); window.removeEventListener('keydown', key); window.removeEventListener('pagehide', save); };
	});
</script>

<Tip />
<HoverCard entries={lib.entries} cells={(id) => previewOf(id)?.cells} />
<div class="land">
	<TopBar page="examples" line="browser-native multiphysics: geometry, mesh, solve and results in the browser" />
	<div class="cols">
		<SidePanel name="Examples" {side} opener="examples-list-button">
			<ExampleTree {groups} {current} start={start || groups[0]?.id} {narrowed} {folded} ongo={go} />
		</SidePanel>
		<div class="view" bind:this={view} style:--bar="{barH}px" onscroll={spy} onwheel={freed} ontouchmove={freed} onpointerdown={freed} onkeydown={freed} role="presentation">
			<div class="bar" bind:offsetHeight={barH}>
				<TreeButton {side} id="examples-list-button" label="Examples list" />
				<div class="q">
					<input bind:this={search} bind:value={query} type="search" placeholder="Search" spellcheck="false" aria-label="Search examples" data-tip="Search: every word must match (/)" />
					<kbd>/</kbd>
				</div>
				<FilterBar entries={lib.entries} bind:query bind:filters {shown} {total} onclear={() => search?.focus()} />
			</div>
			<main>
				<div class="grid" aria-hidden="true" bind:this={probe} bind:clientWidth={probeW}></div>
				{#if !narrowed}<Banner entries={lib.entries} texts={banner} />{/if}
				{#each groups as g, gi (g.id)}
					{@const one = oneRow(g.id)}
					{@const { hero, place, cards, first } = parts(g)}
					{@const more = !narrowed && cards.length > (cols ? first : 6)}
					<section id={sectionAnchor(g.id)} data-section={g.id} tabindex="-1" aria-label={g.label}>
						<FoldTitle name={g.label} n={g.items.length} tip={g.tip} line open={!folded(g.id)} controls="cards-{g.id}" onfold={(t) => fold(g.id, t)}>{#snippet lead()}<SectionIcon section={g.id} />{/snippet}</FoldTitle>
						<div class="grid" class:one={one && (!hero || !cols)} class:fade={one && more} id="cards-{g.id}" hidden={folded(g.id)}>
							{#if hero && place}<Hero item={HEROES.get(hero.id)!} entry={hero.entry!} text={banner[hero.id] ?? ''} span={place.span} rows={place.rows} shape={place.shape} marked={marked === hero.id} end={place.shape !== 'top'} />{/if}
							{#each cards as e, i (e.id)}<Card id={e.id} entry={e.entry} preview={previewOf(e.id)} eager={gi === 0 && i < 8} marked={marked === e.id} off={one && cols > 0 && i >= first} end={place?.shape !== 'tall' || i >= first / 2} />{/each}
						</div>
						{#if more && !folded(g.id)}<button class="more" aria-expanded={!one} aria-controls="cards-{g.id}" onclick={(ev) => expand(g.id, ev.currentTarget.closest('section')!)}>{one ? `Expand${cols ? ` (${cards.length - first} more)` : ''}` : 'Collapse'}</button>{/if}
					</section>
				{/each}
				{#if !shown}<div class="none dim">No example matches. <button onclick={clear}>Clear</button></div>{/if}
			</main>
		</div>
	</div>
</div>

<style>
	.land { height: 100%; display: flex; flex-direction: column; background: var(--bg); }
	.cols { position: relative; flex: 1; min-height: 0; display: flex; }
	/* positioned: the guide of a first visit lies in it (guide/Guide.svelte) */
	.view { position: relative; flex: 1; min-width: 0; overflow-y: auto; overflow-x: hidden; }
	.bar { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 6px 12px; background: var(--bg); border-bottom: 1px solid var(--line); flex-wrap: wrap; }
	.q { position: relative; flex: 0 1 280px; min-width: 160px; display: flex; }
	.q input { width: 100%; padding: 0 22px 0 6px; }
	.q kbd { position: absolute; right: 5px; top: 5px; pointer-events: none; }
	main { padding: 4px 12px 24px; }
	section { margin-top: 32px; scroll-margin-top: calc(var(--bar) + 8px); outline: none; }
	section:first-of-type { margin-top: 8px; }
	section :global(.card) { scroll-margin-top: calc(var(--bar) + 8px); }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(208px, 1fr)); gap: 8px; }
	.grid[hidden] { display: none; }
	.grid.one { grid-template-rows: auto; grid-auto-rows: 0; row-gap: 0; overflow: hidden; }
	/* more cards than shown: the foot of the last row melts into the page, names and tags with it. The layers take no clicks; the card under the mouse or with the keyboard focus is clear */
	.fade :global(.card.end::after) { content: ''; position: absolute; inset: auto -1px -1px; height: 84px; z-index: 1; pointer-events: none; transition: opacity 0.18s; background: linear-gradient(to top, var(--bg) 0, var(--bg) 3px, color-mix(in srgb, var(--bg) 78%, transparent) 14px, color-mix(in srgb, var(--bg) 62%, transparent) 30px, color-mix(in srgb, var(--bg) 46%, transparent) 48px, color-mix(in srgb, var(--bg) 20%, transparent) 66px, color-mix(in srgb, var(--bg) 5%, transparent) 78px, transparent 84px); }
	.fade :global(.card.end:hover::after), .fade :global(.card.end:has(:focus-visible)::after) { opacity: 0; }
	@media (prefers-reduced-motion: reduce) { .fade :global(.card.end::after) { transition: none; } }
	.more { display: block; width: 100%; margin-top: 8px; color: var(--ink-2); }
	.none { padding: 16px 0; display: flex; gap: 8px; align-items: center; }
	@media (max-width: 760px) {
		.bar { padding: 6px 8px; gap: 6px; }
		.q { flex: 1 1 200px; }
		main { padding: 4px 8px 24px; }
		.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
		.grid.one { row-gap: 0; }
		.more { height: 32px; margin-top: 6px; }
	}
</style>
