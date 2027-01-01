<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Model Builder tree (generated from the spec, state/tree.ts). Arrow keys move, Enter or a click selects. "+" right
	// after the text of a row adds to it (results/plot-ops.ts, state/edit-ops.ts; disabled entries say why). The menu of a
	// row opens with a right click (with Shift the browser shows its own), the "..." button, the menu key, Shift+F10 or a
	// long press: the same entries in the same order on every row (state/node-actions.ts). F2 or a double click renames in
	// place (Enter commits, Escape cancels), a double click on another row opens or closes it. The caller applies each
	// action as one operation (DevLog-027, 051, 088).
	import { tick } from 'svelte';
	import type { TreeNode } from '../state/tree';
	import { renamable, type NodeAction, type TreeAction } from '../state/node-actions';
	import Icon from '../icons/Icon.svelte';
	import Menu, { type MenuAt, type MenuItem } from '../ui/Menu.svelte';
	import { plainType, treeIcons } from '../icons/map';
	import { ADD_PARENTS } from '../state/edit-ops';
	import type { NodeEntry as AnyEntry } from '../state/tool-entries';
	const ADDS = new Set<string>(ADD_PARENTS);
	/** rows whose entries are typed into their form */
	const TYPED = new Set<string>(['params', 'provenance', 'assumptions', 'missing']);
	let {
		nodes,
		selected,
		onselect, ontake,
		unavailable = false,
		menu,
		actions,
		onadd,
		onaction,
		active = '',
		onrename, onnaming,
		oncompute,
		busy = false
	}: {
		nodes: TreeNode[];
		selected: string;
		onselect: (p: string) => void;
		/** a click that fills a list elsewhere; true = the row is not selected */
		ontake?: (p: string) => boolean;
		unavailable?: boolean;
		/** add menu of a folder or group node (results) or of a model folder / physics node */
		menu?: (n: TreeNode) => AnyEntry[];
		/** what can be done with a row, with reasons for what cannot */
		actions?: (n: TreeNode) => NodeAction[];
		onadd?: (e: AnyEntry) => void;
		onaction?: (n: TreeNode, a: TreeAction) => void;
		/** pointer of the plot group shown in the graphics pane */
		active?: string;
		/** rename a model node (inline edit committed) */
		onrename?: (n: TreeNode, id: string) => void;
		/** a name is being typed in its row: the tree has to show */
		onnaming?: () => void;
		/** solve a study from its row; `busy`: a run is under way */
		oncompute?: (study: string) => void;
		busy?: boolean;
	} = $props();
	let root = $state<HTMLDivElement>();
	/** pointer of the node being renamed in place */
	let renaming = $state<string | null>(null);
	const canRename = (n: TreeNode) => renamable(n) && !!onrename;
	function startRename(n: TreeNode) { if (canRename(n)) { onselect(n.pointer); onnaming?.(); renaming = n.pointer; } }
	function commitRename(n: TreeNode, v: string) {
		if (renaming !== n.pointer) return;
		renaming = null;
		const id = v.trim();
		if (id && id !== n.label) onrename?.(n, id);
	}
	/** the inline rename field takes the focus with its text selected */
	const focusSel = (el: HTMLInputElement) => { queueMicrotask(() => { el.focus(); el.select(); }); };
	const canAdd = (n: TreeNode) => (n.addable || ADDS.has(n.kind)) && !!menu;
	let closed = $state<Record<string, boolean>>({});
	/** the names of the parameters are listed on demand, or when one is chosen */
	const shut = (n: TreeNode) => closed[n.key] ?? (n.kind === 'params' && !selected.startsWith('/params/'));
	const flat = $derived.by(() => {
		const out: Array<{ n: TreeNode; depth: number }> = [];
		const walk = (ns: TreeNode[], d: number) => { for (const n of ns) { out.push({ n, depth: d }); if (n.children.length && !shut(n)) walk(n.children, d + 1); } };
		walk(nodes, 0);
		return out;
	});
	const parents = $derived.by(() => { const out: TreeNode[] = [], walk = (ns: TreeNode[]) => { for (const n of ns) if (n.children.length) { out.push(n); walk(n.children); } }; walk(nodes); return out; });
	/** every row with rows below it is open */
	export function allOpen(): boolean { return parents.length > 0 && parents.every((n) => !shut(n)); }
	export function setAll(open: boolean) { for (const n of parents) closed[n.key] = !open; }
	/** open the rows above a node and scroll it into view, the tree alone: the page stays */
	export async function reveal(pointer: string) {
		const way = (ns: TreeNode[]): TreeNode[] | null => { for (const n of ns) { if (n.pointer === pointer) return [n]; const below = way(n.children); if (below) return [n, ...below]; } return null; };
		const path = way(nodes);
		if (!path) return;
		for (const n of path.slice(0, -1)) if (shut(n)) closed[n.key] = false;
		await tick();
		const el = rowEl(path.at(-1)!);
		let box = root?.parentElement ?? null;
		while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
		if (!el || !box) return;
		const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
		if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - (b.height - a.height) / 2;
	}
	/** the open menu: the entries to add, or the actions of a row */
	let pop = $state.raw<{ n: TreeNode; add: boolean; items: MenuItem[]; at: MenuAt; keys: boolean; seq: number } | null>(null);
	let seq = 0;
	const addItems = (n: TreeNode): MenuItem[] => (menu?.(n) ?? []).map((e, i) => ({ id: `add:${i}`, label: e.label, ...('raw' in e && e.raw ? { raw: e.raw } : {}), tip: e.tip, no: e.disabled, icon: entryIcon(n, e), ...('head' in e && e.head ? { head: e.head } : {}) }));
	const entryIcon = (n: TreeNode, e: AnyEntry) => ('tool' in e ? e.icon : ('kind' in e ? treeIcons({ kind: e.kind, sub: e.type }) : treeIcons({ kind: 'result', section: e.section, sub: e.type }))[0] ?? (n.kind === 'mesh' || n.kind === 'params' ? n.kind : 'material'));
	const rowEl = (n: TreeNode) => root?.querySelector<HTMLElement>(`[data-row="${CSS.escape(n.key)}"]`);
	/** under the text of the row, for a menu opened with a key */
	const under = (n: TreeNode): MenuAt => { const r = rowEl(n)?.getBoundingClientRect(); return { x: (r?.left ?? 0) + 40, y: r?.bottom ?? 0 }; };
	function openMenu(n: TreeNode, at: MenuAt, keys = false) {
		if (!actions) return;
		// a folder: what goes into it, then the actions; a row with a name: its own actions stay on top
		const own = renamable(n), add = canAdd(n) ? addItems(n) : [];
		if (own && add[0] && !add[0].head) add[0] = { ...add[0], head: `Add to ${n.label}` };
		const line = new Set(['show', 'up', 'yaml', 'delete']);
		const acts: MenuItem[] = actions(n).map((a, i) => ({ id: a.id, label: a.name, icon: a.icon, key: a.key, tip: a.tip, no: a.no, line: i ? line.has(a.id) : !own && add.length > 0 }));
		pop = { n, add: false, at, keys, seq: ++seq, items: own ? [...acts, ...add] : [...add, ...acts] };
	}
	function openAdd(n: TreeNode, el: HTMLElement, keys: boolean) { const r = el.getBoundingClientRect(); pop = { n, add: true, at: { x: r.left, y: r.bottom + 2 }, keys, seq: ++seq, items: addItems(n) }; }
	function picked(i: MenuItem) {
		const n = pop!.n, add = i.id.startsWith('add:') ? menu?.(n)[Number(i.id.slice(4))] : undefined;
		pop = null;
		if (add) onadd?.(add);
		else if (i.id === 'rename') startRename(n);
		else onaction?.(n, i.id as TreeAction);
	}
	/** an action by key, when it applies */
	function act(n: TreeNode, a: TreeAction) { if (actions?.(n).find((x) => x.id === a)?.no === '') onaction?.(n, a); }
	function key(e: KeyboardEvent) {
		if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
		const i = flat.findIndex((r) => r.n.pointer === selected), n = flat[i]?.n;
		if (e.key === 'ArrowDown' && i < flat.length - 1) { e.preventDefault(); onselect(flat[i + 1]!.n.pointer); }
		else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); onselect(flat[i - 1]!.n.pointer); }
		else if (!n) return;
		else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); openMenu(n, under(n), true); }
		else if (e.key === 'ArrowLeft') closed[n.key] = true;
		else if (e.key === 'ArrowRight') closed[n.key] = false;
		else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act(n, 'delete'); }
		else if (e.key === 'F2') { e.preventDefault(); startRename(n); }
	}
	/** right click; the menu key sends the same event after its own press, which has opened the menu already */
	function context(e: MouseEvent, n: TreeNode) {
		if (e.shiftKey || renaming === n.pointer || !actions) return;
		e.preventDefault();
		if (pop) return;
		openMenu(n, { x: e.clientX, y: e.clientY });
	}
	/** a finger held on a row for half a second; the click at its end does not select */
	let held = false;
	function hold(e: PointerEvent, n: TreeNode) {
		held = false;
		if (e.pointerType === 'mouse' || renaming === n.pointer) return;
		const x = e.clientX, y = e.clientY, on = new AbortController();
		const t = setTimeout(() => { on.abort(); held = true; if (!pop) openMenu(n, { x, y }); }, 500);
		const end = (q: PointerEvent) => { if (q.type === 'pointermove' && Math.hypot(q.clientX - x, q.clientY - y) < 10) return; clearTimeout(t); on.abort(); };
		for (const k of ['pointermove', 'pointerup', 'pointercancel'] as const) window.addEventListener(k, end, { signal: on.signal });
	}
	/** an empty block has nothing to show but its add menu; parameters and notes are typed into their form */
	function click(n: TreeNode) {
		if (held) { held = false; return; }
		if (ontake?.(n.pointer)) return;
		onselect(n.pointer);
		const el = n.empty && !TYPED.has(n.kind) && canAdd(n) ? rowEl(n)?.querySelector<HTMLElement>('.add') : null;
		if (el) openAdd(n, el, false);
	}
	function twice(n: TreeNode) { if (canRename(n)) startRename(n); else if (n.children.length) closed[n.key] = !shut(n); }
	const tipOf = (n: TreeNode) => `${n.pointer || '/'}${n.tip ? `\n${n.tip}` : ''}${n.issues ? `\n${n.issues} ${n.unfinished ? 'still to fill in' : 'to correct'}` : ''}${n.kind === 'results' && unavailable ? '\nresults unavailable (see Messages)' : ''}${n.off ? (n.kind === 'result' ? '\ndisabled: not computed' : '\ndisabled: left out') : ''}`;
</script>

<div class="tree" role="tree" tabindex="0" bind:this={root} onkeydown={key}>
	{#each flat as { n, depth } (n.key)}
		{@const icons = treeIcons(n)}
		<div class="row" class:sel={n.pointer === selected} class:act={!!active && n.pointer === active} class:menued={pop?.n.key === n.key} role="treeitem" aria-selected={n.pointer === selected} aria-expanded={n.children.length ? !shut(n) : undefined} tabindex="-1" data-row={n.key} style="padding-left: {4 + depth * 12}px" data-tip={tipOf(n)}
			onclick={() => click(n)} oncontextmenu={(e) => context(e, n)} ondblclick={() => twice(n)} onpointerdown={(e) => hold(e, n)} onkeydown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onselect(n.pointer); } }}>
			{#if n.children.length}
				<button class="tw" tabindex="-1" aria-label={shut(n) ? 'Open' : 'Close'} onclick={(e) => { e.stopPropagation(); closed[n.key] = !shut(n); }} ondblclick={(e) => e.stopPropagation()}>{shut(n) ? '+' : '-'}</button>
			{:else}<span class="tw"></span>{/if}
			{#if icons.length}<span class="ic">{#each icons as name (name)}<Icon {name} />{/each}</span>{/if}
			{#if renaming === n.pointer}
				<input class="ren mono" value={n.label} {@attach focusSel} aria-label="new id" data-tip="New id: Enter renames, Escape cancels"
					onclick={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()}
					onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commitRename(n, (e.currentTarget as HTMLInputElement).value); } else if (e.key === 'Escape') { e.preventDefault(); renaming = null; } }}
					onblur={(e) => commitRename(n, (e.currentTarget as HTMLInputElement).value)} />
			{:else}
				<span class="lab" class:none={n.empty} class:na={(n.kind === 'results' || n.kind === 'result') && unavailable} class:off={n.off}>{n.label}</span>
				{#if n.sub && plainType(n.kind, n.sub) !== n.label}<span class="sub dim" data-tip={plainType(n.kind, n.sub) === n.sub ? undefined : n.sub}>{plainType(n.kind, n.sub)}</span>{/if}
				{#if n.issues}<span class="iss" class:crit={!n.unfinished} class:open={n.unfinished}>{n.issues}</span>{/if}
				{#if canAdd(n)}<button class="rb add" tabindex="-1" aria-label={`Add to ${n.label}`} aria-haspopup="menu" data-tip={`Add to ${n.label}`} onclick={(e) => { e.stopPropagation(); openAdd(n, e.currentTarget, e.detail === 0); }} ondblclick={(e) => e.stopPropagation()}><Icon name="add" /></button>{/if}
				{#if n.kind === 'study' && oncompute}<button class="rb go" tabindex="-1" disabled={busy} aria-label={`Compute ${n.label}`} data-tip={busy ? `Compute ${n.label}: a run is under way` : `Compute ${n.label}`} onclick={(e) => { e.stopPropagation(); oncompute(n.label); }} ondblclick={(e) => e.stopPropagation()}><Icon name="run" /></button>{/if}
				{#if actions}<button class="rb dots" tabindex="-1" aria-label={`Menu of ${n.label}`} aria-haspopup="menu" data-tip="Menu (Shift+F10)" onclick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); openMenu(n, { x: r.left, y: r.bottom + 2 }, e.detail === 0); }} ondblclick={(e) => e.stopPropagation()}><Icon name="more" /></button>{/if}
			{/if}
		</div>
	{/each}
</div>

{#if pop}{@const p = pop}{#key p.seq}<Menu items={p.items} at={p.at} first={p.keys} name={p.add ? `Add to ${p.n.label}` : `Menu of ${p.n.label}`} onpick={picked} onclose={() => (pop = null)} />{/key}{/if}

<style>
	.tree { padding: 2px 0; }
	.row { display: flex; align-items: center; gap: 4px; height: var(--row); cursor: default; padding-right: 16px; white-space: nowrap; overflow: hidden; user-select: none; -webkit-touch-callout: none; }
	.row:hover { background: var(--hover); }
	.sel, .sel:hover { background: var(--sel); }
	.act .lab { background: var(--active); color: var(--accent-ink); padding: 0 4px; }
	.tw { width: 14px; height: 16px; padding: 0; line-height: 14px; font-size: 11px; border: 0; background: transparent; color: var(--ink-3); flex: none; text-align: center; }
	.ic { flex: none; display: inline-flex; color: var(--ink-2); }
	.ic :global(svg) { display: block; height: 14px; width: auto; }
	.lab { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
	.lab.none { color: var(--ink-3); }
	.lab.off { color: var(--ink-3); text-decoration: line-through; }
	.sub { flex: 0 1000 auto; min-width: 0; font-size: 11px; overflow: hidden; text-overflow: ellipsis; }
	.iss { flex: none; font-size: 10px; border: 1px solid var(--crit); padding: 0 3px; }
	.iss.open { color: var(--warn); border-color: var(--warn); }
	/* right after the text, away from the scroll bar at the right edge; names are cut before them. The place of the menu
	   button is kept when it does not show, so nothing in the row moves under the pointer */
	.rb { flex: none; width: 20px; height: 20px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border: 0; background: transparent; color: var(--ink-3); }
	.rb :global(svg) { width: 12px; height: 12px; }
	.rb:hover:not(:disabled) { background: var(--hover-solid); color: var(--ink); }
	.add, .go { color: var(--ink-2); }
	.go:disabled { opacity: 0.4; }
	/* not to be pressed while it does not show: a tap beside a name selects the row */
	.dots { margin-left: -4px; opacity: 0; pointer-events: none; }
	.sel .dots, .menued .dots, .dots:focus-visible { opacity: 1; pointer-events: auto; }
	/* a finger has no hover, yet the browser reports one in the middle of a tap */
	@media (hover: hover) { .row:hover .dots { opacity: 1; pointer-events: auto; } }
	.sel .sub, .sel .tw, .sel .dots { color: var(--ink-2); }
	.row:not(.sel).menued { background: var(--hover); }
	.ren { flex: 1; min-width: 60px; height: 20px; padding: 0 3px; }
</style>
