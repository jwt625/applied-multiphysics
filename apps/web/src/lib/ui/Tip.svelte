<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One tooltip for the page: any element with data-tip shows it after 250 ms under the pointer, and at once when the
	// keyboard moves the focus to it (details live in tooltips, s.6). Escape, a click or the next key hides it.
	// On plain text, where a press does nothing else, a tap or click pins it (popover.ts): a finger has no hover.
	import { onMount } from 'svelte';
	import { follow, keepOpen, onTap } from './popover.ts';
	/** a press on these does something of its own, so it opens no tip; data-acts marks what the page makes clickable without a role */
	const ACTS = 'button, a, input, select, textarea, label, summary, tr[tabindex], [data-acts], [role=button], [role=option], [role=treeitem], [role=tab], [role=slider], [role=separator], [role^=menuitem]';
	let text = $state('');
	let pinned = $state(false);
	let anchor = $state.raw<Element | null>(null);
	let pos = $state('');
	let el = $state<HTMLDivElement>();
	let hide = () => {};
	const close = () => hide();
	$effect(() => { if (text && anchor && el) return follow(anchor, el, (p) => (pos = p), 336); });
	$effect(() => { if (pinned) return keepOpen(() => [anchor, el], close); });
	onMount(() => {
		let timer = 0;
		let cur: Element | null = null;
		/** element that carries aria-describedby while its tip shows */
		let described: Element | null = null;
		/** the last input was a key: a focus set by a click or by code shows no tip */
		let keyboard = false;
		const clear = () => {
			clearTimeout(timer);
			text = '';
			pinned = false;
			if (described?.getAttribute('aria-describedby') === 'amp-tip') described.removeAttribute('aria-describedby');
			described = null;
		};
		/** tips shown so far */
		let shown = 0;
		const show = (a: Element) => {
			const t = a.getAttribute('data-tip') ?? '';
			if (!t) return;
			anchor = a;
			text = t;
			shown++;
		};
		const over = (e: PointerEvent) => {
			if (e.pointerType === 'touch') return;
			const a = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
			if (a === cur || (pinned && (!a || a === anchor))) return;
			cur = a;
			clear();
			if (a) timer = window.setTimeout(() => show(a), 250);
		};
		const focus = (e: FocusEvent) => {
			if (!keyboard) return;
			const t = e.target as Element, a = t.closest?.('[data-tip]') ?? null;
			if (!a && pinned) return;
			clear();
			if (!a) return;
			show(a);
			if (!t.hasAttribute('aria-describedby')) { t.setAttribute('aria-describedby', 'amp-tip'); described = t; }
		};
		hide = () => { clear(); cur = null; };
		// the focus also leaves an element while the page removes it; no state may change at that moment
		const out = () => { const n = shown; queueMicrotask(() => { if (n === shown && !pinned) hide(); }); };
		// a pinned tip closes by the rules of popover.ts
		const down = () => { keyboard = false; if (!pinned) hide(); };
		const key = () => { keyboard = true; if (!pinned) hide(); };
		const offTap = onTap((_, from) => {
			const a = from?.closest('[data-tip]') ?? null;
			if (!a || from!.closest(ACTS)) return;
			const again = pinned && a === anchor;
			hide();
			if (again) return;
			show(a);
			pinned = !!text;
			cur = a;
		});
		const on: Array<[string, (e: never) => void]> = [['pointerover', over], ['pointerdown', down], ['keydown', key], ['focusin', focus], ['focusout', out]];
		for (const [k, f] of on) document.addEventListener(k, f as EventListener);
		return () => { hide(); offTap(); for (const [k, f] of on) document.removeEventListener(k, f as EventListener); };
	});
</script>

{#if text}<div class="tip" class:pinned id="amp-tip" role="tooltip" bind:this={el} style={pos}>{text}</div>{/if}

<style>
	.tip { position: fixed; z-index: 1000; max-width: min(336px, calc(100vw - 8px)); padding: 4px 6px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); font-size: 11px; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; pointer-events: none; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
	.tip.pinned { overflow: auto; pointer-events: auto; user-select: text; }
</style>
