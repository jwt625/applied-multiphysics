<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Bodies with their faces, faces with their edges: show, hide, select. A filter goes over all of them by name.
	import { tick } from 'svelte';
	import PaneHead from '../ui/PaneHead.svelte';
	import type { ViewState } from './view-state.svelte';
	import { rows } from './view-ops';
	import type { Level } from '../post/entities';

	let { v, onclose }: { v: ViewState; onclose: () => void } = $props();
	let open = $state.raw<ReadonlySet<string>>(new Set());
	let q = $state('');
	const list = $derived(v.ents && v.shown ? rows(v.ents, v.shown, open, q) : []);
	const flip = (k: string) => { const s = new Set(open); if (!s.delete(k)) s.add(k); open = s; };
	const bodies = $derived(v.ents?.dom.map((d) => d.id) ?? []);
	const unfolded = $derived(bodies.some((b) => open.has(b)));
	const KIND: Record<Level, string> = { dom: 'body', bnd: 'face', edg: 'edge', pnt: 'point' };
	const kind = (l: Level) => (v.ents?.dim === 2 && l === 'bnd' ? 'edge' : KIND[l]);
	const chosen = $derived<ReadonlySet<string>>(v.pick ? v.pick.held : new Set(v.selected));
	function pick(id: string, l: Level, e: MouseEvent) {
		// a selection field is being filled: the row goes into it
		if (v.pick) { v.pick.row(id, l); return; }
		if (v.level !== 'off') v.level = l;
		v.select(e.shiftKey || e.metaKey || e.ctrlKey ? (chosen.has(id) ? v.selected.filter((x) => x !== id) : [...v.selected, id]) : [id]);
	}
	const H = 20;
	let top = $state(0), h = $state(400);
	const from = $derived(Math.max(0, Math.floor(top / H) - 5)), shown = $derived(list.slice(from, from + Math.ceil(h / H) + 10));
	/** the row that Tab reaches; the arrow keys go on from it */
	let cur = $state('');
	let pane = $state<HTMLElement>();
	const stop = $derived(shown.some((r) => r.key === cur) ? cur : (shown.find((_, i) => (from + i) * H >= top) ?? shown[0])?.key);
	async function to(i: number) {
		const r = list[Math.max(0, Math.min(list.length - 1, i))];
		if (!r || !pane) return;
		const y = list.indexOf(r) * H;
		if (y < pane.scrollTop) pane.scrollTop = y; else if (y + H > pane.scrollTop + h) pane.scrollTop = y + H - h;
		cur = r.key; top = pane.scrollTop;
		await tick();
		pane.querySelector<HTMLElement>('[role=treeitem][tabindex="0"]')?.focus();
	}
	/** The row that holds the keys. A mesh that is built anew takes the rows away for a moment: until they are back the list
	 *  holds the keys itself, then the row of the same name has them again. */
	let held = $state.raw<(typeof list)[number] | null>(null);
	const left = (t: EventTarget | null) => { if (held && !(t instanceof Node && pane?.contains(t))) held = null; };
	$effect(() => {
		const r = held, at = r ? list.findIndex((x) => x.key === r.key) : -1, el = pane;
		if (!r || !el) return;
		// after the rows are drawn; a field that the visitor went to keeps the keys
		void tick().then(() => { const a = document.activeElement; if (held === r && (a === document.body || a === el)) { if (at < 0) el.focus({ preventScroll: true }); else void to(at); } });
	});
	/** the rows are not back yet */
	function waiting(e: KeyboardEvent) {
		if (e.target !== e.currentTarget || !held || e.key !== 'Enter') return;
		v.pick?.row(held.id, held.level);
		e.preventDefault(); e.stopPropagation();
	}
	function keys(e: KeyboardEvent, r: (typeof list)[number]) {
		if (e.target !== e.currentTarget) return;
		const i = list.findIndex((x) => x.key === r.key), page = Math.max(1, Math.floor(h / H) - 1);
		const go = ({ ArrowDown: i + 1, ArrowUp: i - 1, PageDown: i + page, PageUp: i - page, Home: 0, End: list.length - 1 } as Record<string, number>)[e.key];
		if (go !== undefined) void to(go);
		else if (e.key === 'Enter') { if (v.pick) v.pick.row(r.id, r.level); else v.select([r.id]); }
		else if (r.kids && ((e.key === 'ArrowRight' && !r.open) || (e.key === 'ArrowLeft' && r.open))) flip(r.key);
		else return;
		e.preventDefault(); e.stopPropagation();
	}
</script>

<svelte:window onpointerdowncapture={(e) => left(e.target)} onfocusin={(e) => left(e.target)} />

<div class="pane list" aria-label="Bodies, faces and edges">
	<PaneHead name="Entities" at="right" ontoggle={onclose} />
	<div class="tools compact">
		<input type="search" bind:value={q} placeholder="Filter" aria-label="Filter by name" />
		<button data-tip={unfolded ? 'Fold all' : 'Unfold all bodies'} onclick={() => (open = new Set(unfolded ? [] : bodies))}>{unfolded ? 'Fold' : 'Unfold'}</button>
	</div>
	<div class="pb" bind:clientHeight={h} onscroll={(e) => (top = (e.currentTarget as HTMLElement).scrollTop)} role="tree" tabindex="-1" aria-label="Entities" bind:this={pane} onkeydown={waiting}>
		<div style:height="{list.length * H}px">
			<div style:transform="translateY({from * H}px)">
				{#each shown as r (r.key)}
					<div class="row" class:sel={chosen.has(r.id)} class:off={!r.on} role="treeitem" aria-selected={chosen.has(r.id)} aria-expanded={r.kids ? r.open : undefined} tabindex={r.key === stop ? 0 : -1} onfocus={() => { cur = r.key; held = r; v.hover = r.id; }} onblur={() => (v.hover = null)} style:padding-left="{2 + 12 * r.depth}px"
						onpointerenter={() => (v.hover = r.id)} onpointerleave={() => (v.hover = null)} onclick={(e) => pick(r.id, r.level, e)} onkeydown={(e) => keys(e, r)}>
						{#if r.kids}<button class="tw" tabindex="-1" aria-label={r.open ? 'fold' : 'unfold'} onclick={(e) => { e.stopPropagation(); flip(r.key); }}>{r.open ? '-' : '+'}</button>{:else}<span class="tw"></span>{/if}
						<input type="checkbox" tabindex={r.key === stop ? 0 : -1} checked={r.on} aria-label={`Show ${r.label}`} data-tip={r.on ? 'Hide' : 'Show'} onclick={(e) => { e.stopPropagation(); if (r.on) v.hide([r.id]); else v.show([r.id]); }} />
						<span class="lab" data-tip={`${kind(r.level)} ${r.label}`}>{r.label}</span>
						<span class="k dim">{kind(r.level)}</span>
					</div>
				{/each}
				{#if !list.length}<div class="none dim">{q ? 'No match' : 'No entities'}</div>{/if}
			</div>
		</div>
	</div>
</div>

<style>
	.list { position: absolute; inset: 0; }
	.tools { display: flex; gap: 3px; padding: 3px; border-bottom: 1px solid var(--line); }
	.tools input { flex: 1; min-width: 0; }
	.row { display: flex; align-items: center; gap: 4px; height: 20px; white-space: nowrap; cursor: default; user-select: none; }
	.row:hover { background: var(--hover); }
	.sel, .sel:hover { background: var(--sel); }
	.off .lab { color: var(--ink-3); }
	.tw { width: 14px; height: 16px; padding: 0; line-height: 14px; font-size: 11px; border: 0; background: transparent; color: var(--ink-3); flex: none; text-align: center; }
	.row input { margin: 0; flex: none; }
	.lab { overflow: hidden; text-overflow: ellipsis; }
	.k { margin-left: auto; padding: 0 6px; font-size: 10px; }
	.none { padding: 6px; }
</style>
