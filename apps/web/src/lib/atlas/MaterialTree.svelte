<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Tree of the Materials pages: all, groups, materials, and under the open material its properties. One selection:
	// a group filters the table, a material opens its page, a property jumps to its section.
	// The links are not draggable: a splitter move that passes over them would start a link drag and end.
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { GROUP_ICONS, GROUPS, labelOf } from './labels';
	import Icon from '../icons/Icon.svelte';
	import { slug } from './licences';
	import { side } from './side.svelte';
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
	let tree = $state<HTMLElement>();

	afterNavigate((nav) => {
		query = location.search;
		const g = mat ? slug(mat.group) : picked;
		if (nav.type !== 'enter' && nav.from?.url.pathname === nav.to?.url.pathname) return;
		if (g) toggled[g] = true;
		requestAnimationFrame(reveal);
	});
	/** scrolls the tree only, and only when the selected row is out of sight */
	function reveal() {
		const on = tree?.querySelector<HTMLElement>('.on');
		if (!on || !tree) return;
		const r = on.getBoundingClientRect(), t = tree.getBoundingClientRect();
		if (r.top < t.top || r.bottom > t.bottom - 60) tree.scrollTop += r.top - t.top - 60;
	}
	$effect(() => { if (side.over) requestAnimationFrame(reveal); });
	/** search and the other filters stay when the group changes */
	function href(g: string): string {
		const p = new URLSearchParams(mat ? '' : query);
		if (g) p.set('group', g); else p.delete('group');
		return resolve('/materials') + (p.size ? `?${p.toString().replace(/%2C/g, ',')}` : '');
	}
	const close = () => { side.over = false; };
</script>

<nav class="tree" aria-label="Materials" bind:this={tree}>
	<a draggable="false" class="node top" class:on={!mat && !picked} aria-current={!mat && !picked ? 'page' : undefined} href={href('')} onclick={close}><span class="cl">All materials</span><span class="num">{nodes.length}</span></a>
	{#each groups as g (g.id)}
		<div class="fam">
			<button class="tw" onclick={() => (toggled[g.id] = !isOpen(g.id))} aria-expanded={isOpen(g.id)} aria-label="{g.label}, materials">{isOpen(g.id) ? '-' : '+'}</button>
			<a draggable="false" class="node" class:on={picked === g.id} aria-current={picked === g.id ? 'page' : undefined} href={href(g.id)} onclick={() => { toggled[g.id] = true; close(); }} data-tip={g.items.map((m) => m.name).join('\n')}><span class="cl">{g.label}</span><span class="num">{g.items.length}</span></a>
		</div>
		{#if isOpen(g.id)}
			{#each g.items as m (m.id)}
				<a draggable="false" class="node sub" class:on={mat?.id === m.id} aria-current={mat?.id === m.id ? 'page' : undefined} href={resolve('/materials/[id]', { id: m.id })} onclick={close} data-tip="{m.name}: {m.values} values"><span class="cl">{m.name}</span><span class="num">{m.values}</span></a>
				{#if mat?.id === m.id}
					{#each sections as x (x.g)}
						{@const icon = GROUP_ICONS[x.g]}
						<div class="lab">{#if icon}<Icon name={icon} />{/if}{x.g}</div>
						{#each x.items as p (p.id)}<a draggable="false" class="node leaf" href="#p-{p.id}" onclick={close} data-tip={p.name}><span class="cl">{p.name}</span><span class="num">{p.n}</span></a>{/each}
					{/each}
					{#if mat.families.length}
						<div class="lab">Model parameters</div>
						{#each mat.families as f (f.id)}<a draggable="false" class="node leaf" href="#{f.id}" onclick={close} data-tip={f.name}><span class="cl">{f.name}</span><span class="num">{f.n}</span></a>{/each}
					{/if}
					<div class="lab">Origin</div>
					<a draggable="false" class="node leaf" href="#sources" onclick={close}><span class="cl">Sources and licences</span><span class="num">{mat.sources}</span></a>
				{/if}
			{/each}
		{/if}
	{/each}
</nav>

<style>
	.tree { flex: 1; min-width: 0; overflow: auto; background: var(--surface); padding: 4px; display: flex; flex-direction: column; gap: 1px; }
	.fam { display: flex; align-items: center; min-width: 0; flex: none; }
	.tw { width: 14px; height: 22px; padding: 0; border: none; background: transparent; color: var(--ink-3); flex: none; }
	.node { flex: 1; display: flex; align-items: center; justify-content: space-between; height: 22px; gap: 6px; padding: 0 8px; min-width: 0; color: var(--ink); }
	.node:hover, .tw:hover:not(:disabled) { background: var(--hover); text-decoration: none; }
	.top { flex: none; padding-left: 22px; }
	.node.on { background: var(--sel); }
	.sub, .leaf { flex: none; height: 20px; color: var(--ink-2); }
	.sub { padding-left: 26px; }
	.sub.on { color: var(--ink); }
	.leaf { padding-left: 38px; }
	.lab { flex: none; display: flex; align-items: center; gap: 6px; padding: 5px 8px 1px 38px; font-size: 10px; color: var(--ink-3); }
	.lab :global(.ico) { width: 14px; justify-content: center; color: var(--ink-2); }
	.lab :global(.ico svg) { height: 14px; width: auto; }
	.cl { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.num { flex: none; font-variant-numeric: tabular-nums; }
	@media (max-width: 760px) { .node, .tw { height: 32px; } .tw { width: 28px; } .top { padding-left: 36px; } .sub { padding-left: 40px; } .leaf, .lab { padding-left: 52px; } }
</style>
