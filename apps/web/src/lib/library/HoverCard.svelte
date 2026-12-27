<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Description card of an example model: one per page. Any element with data-model="<sims id>" shows it on mouse hover
	// (250 ms) and on keyboard focus; `anchor` shows it for an element that is not focused (picker rows moved to with the
	// arrow keys). data-card="side" puts it beside the element (list rows), else it goes under it. A touch never opens it, and it takes no pointer events, so it cannot block opening the model.
	import { onMount } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import { DIMENSIONS, physicsSteps, STUDIES } from '../icons/map';
	import { cardRows, shownRow, STATUS_TEXT, statusOf } from './compared';
	import { referenceLines, resultTag, typesText, type CatalogEntry } from './catalog';

	let { entries, cells, anchor = null }: {
		entries: readonly CatalogEntry[];
		/** mesh cells of a model, when known */
		cells?: (id: string) => number | undefined;
		anchor?: HTMLElement | null;
	} = $props();

	let host = $state.raw<HTMLElement | null>(null);
	let el = $state<HTMLDivElement>();
	let pos = $state('');
	let moved = $state(0);
	const e = $derived(host ? entries.find((x) => x.id === host!.dataset.model) ?? null : null);
	const steps = $derived(e ? physicsSteps(e.physics, e.couplings) : []);
	const result = $derived(e ? resultTag(e) : null);
	const ref = $derived(e ? referenceLines(e) : null);
	/** graded values outside their limit, with their numbers */
	const rows = $derived(e && e.measured === undefined ? cardRows(e.id, e.ref.status) : []);
	const n = $derived(e ? cells?.(e.id) : undefined);

	$effect(() => { host = anchor; });
	$effect(() => {
		void moved;
		if (!host || !el || !e) return;
		const r = host.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, W = document.documentElement.clientWidth, H = innerHeight;
		const clamp = (v: number, max: number) => Math.max(4, Math.min(v, max - 4));
		const beside = r.right + 4 + w <= W ? r.right + 4 : r.left - 4 - w >= 0 ? r.left - 4 - w : null;
		const under = r.bottom + 4 + h <= H ? r.bottom + 4 : r.top - 4 - h >= 0 ? r.top - 4 - h : null;
		const useSide = beside !== null && (host.dataset.card === 'side' || under === null);
		pos = useSide ? `left: ${beside}px; top: ${clamp(r.top, H - h)}px` : `left: ${clamp(r.left, W - w)}px; top: ${under ?? clamp(r.bottom + 4, H - h)}px`;
	});
	onMount(() => {
		let timer = 0;
		const at = (ev: Event) => (ev.target as Element | null)?.closest?.<HTMLElement>('[data-model]') ?? null;
		const hide = () => { clearTimeout(timer); host = null; };
		let last: HTMLElement | null = null;
		let mx = -1, my = -1;
		const over = (ev: PointerEvent) => {
			// the page scrolled under a resting mouse (keyboard focus does that): not a hover
			if (ev.clientX === mx && ev.clientY === my) return;
			mx = ev.clientX; my = ev.clientY;
			const m = ev.pointerType === 'touch' ? null : at(ev);
			if (m === last) return;
			last = m;
			hide();
			if (m) timer = window.setTimeout(() => (host = m), 250);
		};
		const focus = (ev: FocusEvent) => { const m = at(ev); if (m?.matches(':focus-visible')) { clearTimeout(timer); host = m; } };
		const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') hide(); };
		const press = () => hide();
		// a focused element leaves the page while it is being updated: the state changes after that
		const blur = (ev: FocusEvent) => { queueMicrotask(() => { if (host?.contains(ev.target as Node)) hide(); }); };
		// focus can scroll its element into view: the card moves along
		const scroll = () => { if (host && host === document.activeElement) moved++; else hide(); };
		document.addEventListener('pointerover', over);
		document.addEventListener('focusin', focus);
		document.addEventListener('focusout', blur);
		document.addEventListener('pointerdown', press);
		document.addEventListener('keydown', key);
		document.addEventListener('scroll', scroll, true);
		return () => { clearTimeout(timer); document.removeEventListener('pointerover', over); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', blur); document.removeEventListener('pointerdown', press); document.removeEventListener('keydown', key); document.removeEventListener('scroll', scroll, true); };
	});
</script>

{#if e && result && ref}
	<div class="hc" bind:this={el} style={pos} role="tooltip">
		<div class="t">{e.title}</div>
		<div class="ph">
			{#each steps as p (p.type)}
				{#if p.link}<span class="k" class:both={p.link.icon === 'couple-both'}><Icon name={p.link.icon} /></span><span class="cp">{p.link.label}</span>{/if}
				<Icon name={p.icon} /><span>{p.full}</span>
			{/each}
		</div>
		<div class="ph line"><Icon name={DIMENSIONS[e.dimension].icon} /><span>{DIMENSIONS[e.dimension].full}{#if n}{' '}<span class="dim">{n} cells</span>{/if}</span></div>
		<dl>
			{#if e.studies?.length}<dt>Study</dt><dd>{e.studies.map((x) => STUDIES[x] ?? x).join(', ')}</dd>{/if}
			{#if e.time}<dt>Time</dt><dd>{e.time}</dd>{/if}
			<dt>Example type</dt><dd>{typesText(e) || 'N/A'}</dd>
			{#if ref.reference.length}<dt>Reference</dt><dd>{#each ref.reference as r (r)}<div>{r}</div>{/each}</dd>{/if}
			<dt>Result</dt><dd><span class="tag {result.kind}">{result.text}</span>{#if e.ref.date && !e.measured}{' '}<span class="dim">{e.ref.date}</span>{/if}<div>{result.tip}</div></dd>
		</dl>
		{#each rows as r, i (i)}
			{@const v = shownRow(r)}
			{@const st = STATUS_TEXT[statusOf(r)]}
			<dl class="cmp">
				<dt class="q"><span>{v.label}</span><span class="tag {st.tag}">{st.text}</span></dt>
				<dt>Reference</dt><dt>Computed</dt><dt>Error</dt><dt>Limit</dt>
				<dd>{v.reference} {v.unit}</dd><dd>{v.computed} {v.unit}</dd><dd>{v.error} %</dd><dd>{v.limit}</dd>
			</dl>
		{/each}
		{#if rows.some((r) => statusOf(r) === 'mesh')}<div class="nt">{STATUS_TEXT.mesh.tip}.</div>{/if}
		{#each ref.notes as x (x)}<div class="nt">{x}</div>{/each}
	</div>
{/if}

<style>
	.hc { position: fixed; z-index: 1000; width: 336px; max-width: calc(100vw - 8px); padding: 7px 9px 8px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); font-size: 11px; line-height: 1.4; pointer-events: none; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
	.t { font-weight: 600; font-size: 12px; margin-bottom: 5px; }
	.ph { display: grid; grid-template-columns: 16px 1fr; column-gap: 7px; row-gap: 2px; align-items: center; }
	.k { display: flex; justify-content: center; height: 12px; align-items: center; color: var(--ink-3); transform: rotate(90deg); }
	.cp, .dim { color: var(--ink-3); }
	.line { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line); }
	dl { display: grid; grid-template-columns: 74px 1fr; gap: 2px 7px; margin: 5px 0 0; }
	dt { color: var(--ink-3); }
	dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
	.cmp { grid-template-columns: 1.3fr 1.3fr 1fr 1fr; padding-top: 5px; border-top: 1px solid var(--line); }
	.q { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; gap: 6px; color: var(--ink); }
	.nt { margin-top: 4px; color: var(--ink-2); }
</style>
