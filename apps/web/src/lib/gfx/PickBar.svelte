<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Shown in the picture while a selection field is filled: for which entry, what a click takes, how much is taken.
	import Tool from '../ui/Tool.svelte';
	import type { Picking } from '../workbench/picking.svelte';
	import type { IconName } from '../icons/map';
	import type { Level } from '../post/entities';
	let { picking, ondone }: { picking: Picking; ondone: () => void } = $props();
	const ICON: Record<Level, IconName> = { dom: 'sel-body', bnd: 'sel-face', edg: 'sel-edge', pnt: 'sel-point' };
	const levels = $derived(picking.levels());
	const n = $derived(picking.count);
	const v = $derived(picking.view);
	const faces = $derived(!!picking.at?.kinds.includes('bnd') && !picking.at.kinds.includes('dom'));
	const under = $derived.by(() => { const at = v?.hover, b = picking.behind, h = b && (!at || at === b.front) ? b.id : at; if (!h) return ''; const by = picking.holders.get(h); return `${picking.name(h)}${by ? `, in ${by}` : ''}`; });
	const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
</script>

<div class="pick" class:listed={picking.aside > 0} style:--aside="{picking.aside}px" role="toolbar" aria-label="Picking">
	<span class="for" data-tip={`A click takes or drops, another at the same place goes on to what lies behind. A shape clicked in the tree is taken too. Esc ends.`}>{picking.at?.label}</span>
	{#if levels.length > 1 || faces}
		<span class="seg icons">
			{#each levels as l (l.level)}<Tool icon={picking.flat && l.level === 'bnd' ? 'sel-edge' : ICON[l.level]} name={cap(picking.word(2, l.level))} no={l.no} on={picking.kind === l.level && !picking.byBody} onclick={() => picking.setLevel(l.level)} />{/each}
			{#if faces}<Tool icon="sel-body" name={`${cap(picking.word(2, 'bnd'))} of a body`} tip="a click takes its outside, but for what other entries have" on={picking.byBody} onclick={() => picking.setLevel('bnd', !picking.byBody)} />{/if}
		</span>
	{/if}
	{#if v?.ents?.dim === 3}<Tool icon="select" name="Box" tip="drag over what to take" on={v.boxing} onclick={() => (v.boxing = !v.boxing)} />{/if}
	<button type="button" class="ls" class:on={picking.listed} aria-pressed={picking.listed} data-tip="Bodies, faces and edges by name, with a filter" onclick={() => (picking.listed = !picking.listed)}>List</button>
	<span class="n" aria-live="polite">{n ? `${n} ${picking.word(n)}` : `Click ${picking.flat ? 'the' : 'a'} ${picking.byBody ? 'body' : picking.word(picking.flat ? 2 : 1)}`}</span>
	<span class="u" class:warn={!!picking.note}>{picking.note || under}</span>
	<button type="button" class="go" data-tip="End picking (Esc)" onclick={ondone}>Done</button>
</div>

<style>
	.pick { position: absolute; left: calc(50% - var(--aside) / 2); bottom: 30px; transform: translateX(-50%); z-index: 2; display: flex; align-items: center; gap: 8px; height: 30px; max-width: calc(100% - var(--aside) - 100px); padding: 0 3px 0 8px; background: var(--surface); border: 1px solid var(--border); font-size: 11px; white-space: nowrap; }
	.for { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
	.n { color: var(--ink-2); }
	.ls { flex: none; padding: 0 6px; font-size: 11px; }
	.ls.on { background: var(--sel); }
	.u { min-width: 90px; flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; color: var(--ink-3); font-family: var(--mono); }
	.u.warn { color: var(--warn); font-family: inherit; }
	@media (max-width: 760px) {
		.pick { left: 6px; right: 6px; bottom: 54px; transform: none; max-width: none; height: 38px; }
		/* the list stands below the picture there */
		.pick.listed { bottom: calc(42% + 4px); }
		.n { flex: none; }
		.u { min-width: 0; flex: 1; }
		.go { height: 30px; min-width: 52px; }
	}
</style>
