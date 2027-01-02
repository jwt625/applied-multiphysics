<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Tree of the examples: sections and their examples. It moves the examples page to a place and never opens a model.
	// The rows are links to that place, so the workbench can use the same tree; the examples page takes the click itself.
	// Arrow keys: up and down between rows, right opens a section, left folds it or goes to it from an example.
	import { resolve } from '$app/paths';
	import Icon from '../icons/Icon.svelte';
	import { sectionIcon } from '../icons/map';
	import PhysicsIcons from '../icons/PhysicsIcons.svelte';
	import { clickItem, plainClick } from '../ui/fold';
	import { cardAnchor, sectionAnchor, type ExampleGroup } from './groups';
	import { examples as side } from './side.svelte';

	let { groups, current = '', start = '', narrowed = false, model = '', folded = () => false, ongo }: {
		groups: readonly ExampleGroup[];
		/** section in view */
		current?: string;
		/** section that is open until the visitor says otherwise */
		start?: string;
		/** a search or filter is set: every section shows its matches until the visitor says otherwise */
		narrowed?: boolean;
		/** the open model (workbench) */
		model?: string;
		/** is the section folded on the page */
		folded?: (section: string) => boolean;
		/** takes the click; without it the link leads to the examples page */
		ongo?: (section: string, example?: string) => void;
	} = $props();
	let tree = $state<HTMLElement>();
	const isOpen = $derived((id: string) => side.open[id] ?? (narrowed || id === start));

	function section(e: MouseEvent, id: string) {
		if (!plainClick(e)) return;
		const next = clickItem(isOpen(id), id === current && !folded(id));
		side.setOpen(id, next.open);
		if (ongo || !next.go) e.preventDefault();
		if (next.go) leave(id);
	}
	/** without a page beside it the link leads to the examples page, where the panel is open then */
	function leave(id: string, ex?: string) { if (ongo) ongo(id, ex); else side.panes.toggle('tree', false); }
	function example(e: MouseEvent, id: string, ex: string) {
		if (!plainClick(e)) return;
		if (ongo) e.preventDefault();
		leave(id, ex);
	}
	function key(e: KeyboardEvent) {
		const at = (e.target as HTMLElement).closest<HTMLElement>('a.node');
		if (!at || !tree || e.metaKey || e.ctrlKey || e.altKey) return;
		const rows = [...tree.querySelectorAll<HTMLElement>('a.node')], i = rows.indexOf(at), sec = at.dataset.section!;
		const move = (n: number) => rows[Math.max(0, Math.min(rows.length - 1, n))]?.focus();
		if (e.key === 'ArrowDown') move(i + 1);
		else if (e.key === 'ArrowUp') move(i - 1);
		else if (e.key === 'Home') move(0);
		else if (e.key === 'End') move(rows.length - 1);
		else if (e.key === 'ArrowRight') { if (at.classList.contains('sub')) return; if (isOpen(sec)) move(i + 1); else side.setOpen(sec, true); }
		else if (e.key === 'ArrowLeft') { if (at.classList.contains('sub')) rows.find((r) => r.dataset.section === sec)?.focus(); else side.setOpen(sec, false); }
		else return;
		e.preventDefault();
	}
	// the section in view stays in sight; only the tree scrolls
	$effect(() => {
		void current;
		void side.panes.shut.tree;
		const on = tree?.querySelector<HTMLElement>('.on');
		if (!on || !tree) return;
		const r = on.getBoundingClientRect(), t = tree.getBoundingClientRect();
		if (r.top < t.top) tree.scrollTop += r.top - t.top - 4;
		else if (r.bottom > t.bottom) tree.scrollTop += r.bottom - t.bottom + 60;
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the arrow keys move between the links inside) -->
<nav class="tree" aria-label="Examples" data-side-keys bind:this={tree} onkeydown={key}>
	{#each groups as g (g.id)}
		{@const open = isOpen(g.id)}
		<div class="fam">
			<button class="tw" tabindex="-1" aria-expanded={open} aria-label="{g.label}, examples" onclick={() => side.setOpen(g.id, !open)}>{open ? '-' : '+'}</button>
			<a draggable="false" class="node" class:on={current === g.id} data-section={g.id} aria-expanded={open} aria-current={current === g.id ? 'location' : undefined} href="{resolve('/')}#{sectionAnchor(g.id)}" data-sveltekit-reload onclick={(e) => section(e, g.id)} data-tip={g.tip}><span class="si"><Icon name={sectionIcon(g.id)} /></span><span class="cl">{g.label}</span><span class="num">{g.items.length}</span></a>
		</div>
		{#if open}
			{#each g.items as x (x.id)}
				<a draggable="false" class="node sub" class:on={x.id === model} aria-current={x.id === model ? 'true' : undefined} data-section={g.id} data-example={x.id} href="{resolve('/')}#{cardAnchor(x.id)}" data-sveltekit-reload onclick={(e) => example(e, g.id, x.id)} data-tip={x.title}><span class="cl">{x.title}</span>{#if x.entry}<span class="ic"><PhysicsIcons physics={x.entry.physics} couplings={x.entry.couplings} /></span>{/if}</a>
			{/each}
		{/if}
	{/each}
	{#if !groups.length}<div class="none dim">No example matches.</div>{/if}
</nav>

<style>
	.tree { flex: 1; min-width: 0; min-height: 0; overflow: auto; padding: 4px; display: flex; flex-direction: column; gap: 1px; }
	.fam { display: flex; align-items: center; min-width: 0; flex: none; }
	.tw { width: 14px; height: 20px; padding: 0; border: none; background: transparent; color: var(--ink-3); flex: none; }
	.node { flex: 1; display: flex; align-items: center; height: 20px; gap: 6px; padding: 0 8px; min-width: 0; color: var(--ink); }
	.node:hover, .tw:hover:not(:disabled) { background: var(--hover); }
	.node.on { background: var(--sel); }
	.sub { flex: none; padding-left: 22px; color: var(--ink-2); }
	.si { flex: none; display: inline-flex; color: var(--ink-3); }
	.ic { flex: none; display: inline-flex; }
	.cl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.num { flex: none; font-variant-numeric: tabular-nums; }
	.none { padding: 4px 8px; }
	@media (max-width: 760px) { .node, .tw { height: 32px; } .tw { width: 28px; } .sub { padding-left: 36px; } }
</style>
