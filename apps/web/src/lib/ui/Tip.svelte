<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One tooltip for the page: any element with data-tip shows it after 250 ms under the pointer, and at once when the
	// keyboard moves the focus to it (details live in tooltips, s.6). Escape, a click or the next key hides it.
	import { onMount } from 'svelte';
	let text = $state('');
	let x = $state(0);
	let y = $state(0);
	// near the bottom edge the tip sits above its element: measured after render so it never covers it (audit M8)
	let above = $state(false);
	let anchorTop = $state(0);
	let el = $state<HTMLDivElement>();
	const top = $derived(above && el ? Math.max(4, anchorTop - 4 - el.offsetHeight) : y);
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
			if (described?.getAttribute('aria-describedby') === 'amp-tip') described.removeAttribute('aria-describedby');
			described = null;
		};
		/** tips shown so far */
		let shown = 0;
		const show = (a: Element) => {
			const t = a.getAttribute('data-tip') ?? '';
			if (!t) return;
			const r = a.getBoundingClientRect();
			x = Math.max(4, Math.min(window.innerWidth - 340, r.left));
			y = r.bottom + 4;
			above = r.bottom + 64 > window.innerHeight;
			anchorTop = r.top;
			text = t;
			shown++;
		};
		const over = (e: PointerEvent) => {
			const a = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
			if (a === cur) return;
			cur = a;
			clear();
			if (a) timer = window.setTimeout(() => show(a), 250);
		};
		const focus = (e: FocusEvent) => {
			if (!keyboard) return;
			const t = e.target as Element, a = t.closest?.('[data-tip]') ?? null;
			clear();
			if (!a) return;
			show(a);
			if (!t.hasAttribute('aria-describedby')) { t.setAttribute('aria-describedby', 'amp-tip'); described = t; }
		};
		const hide = () => { clear(); cur = null; };
		// the focus also leaves an element while the page removes it; no state may change at that moment
		const out = () => { const n = shown; queueMicrotask(() => { if (n === shown) hide(); }); };
		const down = () => { keyboard = false; hide(); };
		const key = () => { keyboard = true; hide(); };
		const on: Array<[string, (e: never) => void]> = [['pointerover', over], ['pointerdown', down], ['keydown', key], ['focusin', focus], ['focusout', out]];
		for (const [k, f] of on) document.addEventListener(k, f as EventListener);
		return () => { hide(); for (const [k, f] of on) document.removeEventListener(k, f as EventListener); };
	});
</script>

{#if text}<div class="tip" id="amp-tip" role="tooltip" bind:this={el} style="left: {x}px; top: {top}px">{text}</div>{/if}

<style>
	.tip { position: fixed; z-index: 1000; max-width: min(336px, calc(100vw - 8px)); padding: 4px 6px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); font-size: 11px; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; pointer-events: none; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
</style>
