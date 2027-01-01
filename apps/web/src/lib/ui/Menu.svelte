<script lang="ts" module>
	import type { IconName } from '../icons/map';
	export interface MenuItem { id: string; label: string; icon?: IconName; /** its name in the model file */ raw?: string; /** its shortcut */ key?: string; tip?: string; /** why it does nothing now */ no?: string; /** entries of its submenu */ sub?: MenuItem[]; /** a line above it */ line?: boolean; /** heading above it */ head?: string; /** the chosen one */ on?: boolean }
	export interface MenuAt { x: number; y: number; /** the right edge to stand at when there is no room to the right */ left?: number }
</script>

<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A menu at a point of the window, or beside the button that opened it (DevLog-088). Always whole inside the window.
	// Up and Down move, Right or Enter opens a submenu, Left closes it, letters jump, Escape and a press elsewhere close
	// (popover.ts). The focus goes back to where it was.
	import { onMount } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import { keepOpen } from './popover.ts';
	import Menu from './Menu.svelte';
	let { items, at, name, onpick, onclose, sub = false, first = sub }: { items: MenuItem[]; /** px of the window */ at: MenuAt; name: string; onpick: (i: MenuItem) => void; onclose: () => void; /** it is the submenu of another one */ sub?: boolean; /** the focus starts on the first entry (opened with a key) */ first?: boolean } = $props();
	let box = $state<HTMLDivElement>();
	let pos = $state('visibility: hidden');
	let open = $state.raw<{ id: string; at: MenuAt; keys: boolean } | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const all = () => [...(box?.querySelectorAll<HTMLButtonElement>(':scope > button') ?? [])];
	onMount(() => {
		const had = document.activeElement as HTMLElement | null, el = box!;
		const w = el.offsetWidth, h = el.offsetHeight;
		const x = at.x + w + 4 <= innerWidth ? at.x : at.left !== undefined && at.left - w >= 4 ? at.left - w : innerWidth - w - 4;
		el.style.cssText = pos = `left: ${Math.max(4, x)}px; top: ${Math.max(4, Math.min(at.y, innerHeight - h - 4))}px`;
		if (first) all()[0]?.focus({ preventScroll: true }); else if (!sub) el.focus({ preventScroll: true });
		const off = sub ? () => {} : keepOpen(() => [el], () => onclose());
		return () => { off(); clearTimeout(timer); if (!sub && (document.activeElement === document.body || el.contains(document.activeElement))) had?.focus({ preventScroll: true }); };
	});
	function openSub(i: MenuItem, el: HTMLElement, keys: boolean) {
		clearTimeout(timer);
		if (open?.id === i.id) return;
		const r = el.getBoundingClientRect(), b = box!.getBoundingClientRect();
		open = { id: i.id, at: { x: b.right - 2, y: r.top - 4, left: b.left + 2 }, keys };
	}
	function pick(i: MenuItem, el: HTMLElement, keys = false) { if (i.no) return; if (i.sub) openSub(i, el, keys); else onpick(i); }
	function over(i: MenuItem, el: HTMLElement, e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		clearTimeout(timer);
		// the short wait lets the pointer cross the other rows on its way into the submenu
		timer = setTimeout(() => { if (i.sub && !i.no) openSub(i, el, false); else open = null; }, 180);
	}
	function key(e: KeyboardEvent) {
		if (e.key === 'Escape') return;
		const bs = all(), n = bs.length, k = bs.indexOf(document.activeElement as HTMLButtonElement);
		e.stopPropagation();
		const go = (j: number) => { e.preventDefault(); open = null; bs[(j + n) % n]?.focus(); };
		if (e.key === 'ArrowDown') go(k + 1);
		else if (e.key === 'ArrowUp') go(k < 0 ? n - 1 : k - 1);
		else if (e.key === 'Home') go(0);
		else if (e.key === 'End') go(n - 1);
		else if (e.key === 'ArrowRight' && items[k]?.sub) { e.preventDefault(); pick(items[k]!, bs[k]!, true); }
		else if (e.key === 'ArrowLeft' && sub) { e.preventDefault(); onclose(); }
		else if (e.key === 'Tab') { e.preventDefault(); onclose(); }
		else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey) { const c = e.key.toLowerCase(), j = items.map((_, d) => (k + 1 + d) % n).find((x) => items[x]!.label.toLowerCase().startsWith(c)); if (j !== undefined) go(j); }
	}
	function closeSub(id: string) { open = null; all()[items.findIndex((x) => x.id === id)]?.focus(); }
</script>

<!-- the submenu lies inside the box, so that a press in it is not a press elsewhere; a fixed box is not cut by it -->
<div class="menu" bind:this={box} style={pos} role="menu" aria-label={name} tabindex="-1" onkeydown={key} oncontextmenu={(e) => e.preventDefault()}>
	{#each items as i (i.id)}
		{#if i.head}<div class="head" role="presentation">{i.head}</div>{/if}
		<button type="button" role="menuitem" class:line={i.line} class:open={open?.id === i.id} class:cur={i.on} aria-current={i.on ? 'true' : undefined} class:del={i.id === 'delete'} aria-disabled={!!i.no} aria-haspopup={i.sub ? 'menu' : undefined} aria-expanded={i.sub ? open?.id === i.id : undefined} tabindex="-1" data-raw={i.raw} data-tip={i.no ? `${i.label}: ${i.no}` : i.tip || undefined}
			onpointerenter={(e) => over(i, e.currentTarget, e)} onclick={(e) => pick(i, e.currentTarget, e.detail === 0)}>
			<span class="ic">{#if i.icon}<Icon name={i.icon} />{/if}</span><span class="t">{i.label}</span>{#if i.sub}<span class="k more"></span>{:else if i.key}<span class="k">{i.key}</span>{/if}
		</button>
	{/each}
	{#if !items.length}<div class="none">Nothing to add here</div>{/if}
	{#if open}
		{@const o = open}
		{@const i = items.find((x) => x.id === o.id)}
		{#if i?.sub}{#key o.id}<Menu items={i.sub} at={o.at} name={i.label} sub first={o.keys} {onpick} onclose={() => closeSub(o.id)} />{/key}{/if}
	{/if}
</div>

<style>
	.menu { position: fixed; z-index: 1050; min-width: 168px; max-width: calc(100vw - 8px); max-height: calc(100vh - 8px); overflow: auto; padding: 3px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); box-shadow: 0 4px 14px var(--shadow); outline: none; }
	.menu > button { display: flex; align-items: center; gap: 7px; width: 100%; height: 22px; padding: 0 6px 0 4px; border: 0; background: transparent; color: var(--ink); font-size: 12px; text-align: left; white-space: nowrap; }
	.menu > button.line { position: relative; margin-top: 7px; }
	.menu > button.line::before { content: ''; position: absolute; left: 0; right: 0; top: -4px; border-top: 1px solid var(--line); pointer-events: none; }
	.menu > button:hover:not(:disabled), .menu > button:focus-visible, .menu > button.open { background: var(--sel); outline: 0; }
	.menu > button.del[aria-disabled='false']:is(:hover, :focus-visible) { background: var(--crit-fill); color: var(--accent-ink); }
	.menu > button[aria-disabled='true'] { color: color-mix(in srgb, var(--ink-3) 60%, transparent); cursor: default; }
	.menu > button.cur { background: var(--sel); }
	.head { padding: 4px 6px 2px; color: var(--ink-3); font-size: 11px; }
	.ic { width: 16px; height: 16px; flex: none; display: inline-flex; align-items: center; justify-content: center; color: var(--ink-2); }
	.del:is(:hover, :focus-visible) .ic, [aria-disabled='true'] .ic { color: inherit; }
	.ic :global(svg) { height: 14px; width: auto; }
	.t { flex: 1; overflow: hidden; text-overflow: ellipsis; }
	.k { padding-left: 14px; color: var(--ink-3); font-size: 11px; }
	.del:is(:hover, :focus-visible) .k, [aria-disabled='true'] .k { color: inherit; }
	.more::after { content: ''; display: block; border: 4px solid transparent; border-left-color: currentColor; border-right: 0; }
	.none { padding: 3px 8px; color: var(--ink-3); font-size: 11px; }
	/* a finger needs taller rows */
	@media (pointer: coarse) { .menu > button { height: 32px; } }
</style>
