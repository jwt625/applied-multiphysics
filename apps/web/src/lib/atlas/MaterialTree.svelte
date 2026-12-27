<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Tree of the Materials pages: all, groups, materials, and under the material of the page its properties by kind.
	// One selection: a group filters the table, a material opens its page, a property jumps to its section. Every item
	// with children opens and folds by its name (ui/fold.ts) and by its sign; a fold leaves the page as it is. The
	// properties are known for the material of the page only, so the sign of another material opens its page.
	// The links are not draggable: a splitter move that passes over them would start a link drag and end.
	import { flushSync } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { GROUP_ICONS, GROUPS, labelOf } from './labels';
	import Icon from '../icons/Icon.svelte';
	import type { IconName } from '../icons/map';
	import { clickItem, plainClick } from '../ui/fold';
	import { slug } from './licences';
	import { foldKey, side } from './side.svelte';
	import type { MaterialSummary, TreeNode } from './types';

	let { nodes }: { nodes: TreeNode[] } = $props();
	const groups = $derived.by(() => {
		const n = new Map<string, TreeNode[]>();
		for (const m of nodes) n.set(m.group, [...(n.get(m.group) ?? []), m]);
		return [...n].map(([label, items]) => ({ id: slug(label), label, items })).sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, 'en'));
	});
	const mat = $derived((page.data as { material?: MaterialSummary }).material);
	const sections = $derived(mat ? GROUPS.map((g) => ({ g, items: mat.props.filter((p) => labelOf(p.id).group === g) })).filter((x) => x.items.length) : []);
	/** the query exists in the browser only (the pages are built without one) */
	let query = $state('');
	const picked = $derived(mat ? '' : (new URLSearchParams(query).get('group') ?? ''));
	let toggled = $state<Record<string, boolean>>({});
	/** the group of the selection starts open, also in the built page */
	const isOpen = $derived((g: string) => toggled[g] ?? (g === picked || (!!mat && slug(mat.group) === g)));
	const matKey = (id: string) => `m ${id}`, kindKey = (kind: string) => `k ${mat?.id} ${kind}`;
	const matOpen = $derived((id: string) => mat?.id === id && (toggled[matKey(id)] ?? true));
	const kindOpen = $derived((kind: string) => toggled[kindKey(kind)] ?? true);
	/** click on the name of an item with children; the link leads there when it has to */
	function click(e: MouseEvent, key: string, open: boolean, here: boolean) {
		if (!plainClick(e)) return;
		const next = clickItem(open, here);
		toggled[key] = next.open;
		if (!next.go) e.preventDefault();
	}
	let tree = $state<HTMLElement>();

	afterNavigate((nav) => {
		query = location.search;
		const g = mat ? slug(mat.group) : picked;
		if (nav.type !== 'enter' && nav.from?.url.pathname === nav.to?.url.pathname) return;
		if (g) toggled[g] = true;
		if (mat) toggled[matKey(mat.id)] = true;
		requestAnimationFrame(reveal);
	});
	/** scrolls the tree only, and only when the selected row is out of sight */
	function reveal() {
		const on = tree?.querySelector<HTMLElement>('.on');
		if (!on || !tree) return;
		const r = on.getBoundingClientRect(), t = tree.getBoundingClientRect();
		if (r.top < t.top || r.bottom > t.bottom - 60) tree.scrollTop += r.top - t.top - 60;
	}
	$effect(() => { if (side.over || !side.panes.shut.tree) requestAnimationFrame(reveal); });
	/** search and the other filters stay when the group changes */
	function href(g: string): string {
		const p = new URLSearchParams(mat ? '' : query);
		if (g) p.set('group', g); else p.delete('group');
		return resolve('/materials') + (p.size ? `?${p.toString().replace(/%2C/g, ',')}` : '');
	}
	/** on a phone the panel covers the page: it closes when there is nothing further to choose */
	const close = () => { side.over = false; };
	/** a folded section of the page opens before the link goes to it */
	function leaf(e: MouseEvent, anchor: string) {
		if (!plainClick(e)) return;
		flushSync(() => side.folds.set(foldKey(mat!.id, anchor), false));
		close();
	}
</script>

<nav class="tree" aria-label="Materials" bind:this={tree}>
	<a draggable="false" class="node top" class:on={!mat && !picked} aria-current={!mat && !picked ? 'page' : undefined} href={href('')} onclick={close}><span class="cl">All materials</span><span class="num">{nodes.length}</span></a>
	{#each groups as g (g.id)}
		<div class="fam">
			<button class="tw" onclick={() => (toggled[g.id] = !isOpen(g.id))} aria-expanded={isOpen(g.id)} aria-label="{g.label}, materials">{isOpen(g.id) ? '-' : '+'}</button>
			<a draggable="false" class="node" class:on={picked === g.id} aria-current={picked === g.id ? 'page' : undefined} href={href(g.id)} aria-expanded={isOpen(g.id)} onclick={(e) => click(e, g.id, isOpen(g.id), picked === g.id)} data-tip={g.items.map((m) => m.name).join('\n')}><span class="cl">{g.label}</span><span class="num">{g.items.length}</span></a>
		</div>
		{#if isOpen(g.id)}
			{#each g.items as m (m.id)}
				{@const here = mat?.id === m.id}
				{@const open = matOpen(m.id)}
				<div class="fam l1">
					{#if here}<button class="tw" onclick={() => (toggled[matKey(m.id)] = !open)} aria-expanded={open} aria-label="{m.name}, properties">{open ? '-' : '+'}</button>{:else}<a draggable="false" class="tw" tabindex="-1" aria-hidden="true" href={resolve('/materials/[id]', { id: m.id })}>+</a>{/if}
					<a draggable="false" class="node sub" class:on={here} aria-current={here ? 'page' : undefined} aria-expanded={open} href={resolve('/materials/[id]', { id: m.id })} onclick={(e) => click(e, matKey(m.id), open, here)} data-tip="{m.name}: {m.values} values"><span class="cl">{m.name}</span><span class="num">{m.values}</span></a>
				</div>
				{#if open && mat}
					{#each sections as x (x.g)}
						{@render kind(x.g, x.items.map((p) => ({ href: `#p-${p.id}`, name: p.name, n: p.n })))}
					{/each}
					{#if mat.families.length}{@render kind('Model parameters', mat.families.map((f) => ({ href: `#${f.id}`, name: f.name, n: f.n })))}{/if}
					{@render kind('Origin', [{ href: '#sources', name: 'Sources and licences', n: mat.sources }])}
				{/if}
			{/each}
		{/if}
	{/each}
</nav>

<!-- properties of one kind; the kind itself has no place on the page, so its name only opens and folds -->
{#snippet kind(name: string, items: Array<{ href: string; name: string; n: number }>)}
	{@const icon = (GROUP_ICONS as Readonly<Record<string, IconName | undefined>>)[name]}
	<button class="lab" aria-expanded={kindOpen(name)} onclick={() => (toggled[kindKey(name)] = !kindOpen(name))}><span class="sg">{kindOpen(name) ? '-' : '+'}</span>{#if icon}<Icon name={icon} />{/if}{name}</button>
	{#if kindOpen(name)}
		{#each items as p (p.href)}<a draggable="false" class="node leaf" href={p.href} onclick={(e) => leaf(e, p.href.slice(1))} data-tip={p.name}><span class="cl">{p.name}</span><span class="num">{p.n}</span></a>{/each}
	{/if}
{/snippet}

<style>
	.tree { flex: 1; min-width: 0; min-height: 0; overflow: auto; padding: 4px; display: flex; flex-direction: column; gap: 1px; }
	.fam { display: flex; align-items: center; min-width: 0; flex: none; }
	.tw { width: 14px; height: 20px; padding: 0; border: none; background: transparent; color: var(--ink-3); flex: none; }
	.node { flex: 1; display: flex; align-items: center; justify-content: space-between; height: 20px; gap: 6px; padding: 0 8px; min-width: 0; color: var(--ink); }
	.node:hover, .tw:hover:not(:disabled) { background: var(--hover); text-decoration: none; }
	.top { flex: none; padding-left: 22px; }
	.node.on { background: var(--sel); }
	a.tw { display: flex; align-items: center; justify-content: center; }
	.sub, .leaf { height: 20px; color: var(--ink-2); }
	.l1 { padding-left: 14px; }
	.sub.on { color: var(--ink); }
	.leaf { flex: none; padding-left: 50px; }
	.lab { flex: none; display: flex; align-items: center; gap: 6px; height: 20px; margin-top: 4px; padding: 0 8px 0 28px; border: 0; background: transparent; font-size: 10px; color: var(--ink-3); }
	.lab:hover:not(:disabled) { background: var(--hover); }
	.sg { width: 14px; margin-right: -4px; font-size: 12px; text-align: center; flex: none; }
	.lab :global(.ico) { width: 14px; justify-content: center; color: var(--ink-2); }
	.lab :global(.ico svg) { height: 14px; width: auto; }
	.cl { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.num { flex: none; font-variant-numeric: tabular-nums; }
	@media (max-width: 760px) { .node, .tw, .lab { height: 32px; } .tw { width: 28px; } .top { padding-left: 36px; } .l1 { padding-left: 16px; } .leaf { padding-left: 64px; } .lab { padding-left: 44px; } }
</style>
