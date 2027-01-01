<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One tooltip for the page: any element with data-tip shows it after 1 s under the pointer when it is a control (a name
	// is no help to someone who is already pressing it), after 250 ms on plain text, and at once when the keyboard moves
	// the focus to it. From one control straight to the next while a tip is open: no wait. Escape, a click or the next key
	// hides it; after a click it stays away until the pointer has left the control. On plain text, where a press does nothing else, a tap or click pins it (popover.ts): a finger has no
	// hover. On a control a long press shows it and does not press the control. A greyed control does nothing on a press, so it
	// is treated as plain text: its reason comes at once, and a tap or click pins it.
	import { onMount, untrack } from 'svelte';
	import { hover } from './hover.svelte.ts';
	import { follow, keepOpen, onTap } from './popover.ts';
	/** a press on these does something of its own, so it opens no tip; data-acts marks what the page makes clickable without a role */
	const ACTS = 'button, a, input, select, textarea, label, summary, tr[tabindex], [data-acts], [role=button], [role=option], [role=treeitem], [role=tab], [role=slider], [role=separator], [role^=menuitem]';
	const ENDS = ['pointerup', 'pointercancel', 'pointermove'] as const;
	const WAIT = 1000, WAIT_TEXT = 250, NEXT = 300, HOLD = 500;
	/** a tip on a control: its own data-tip, or that of the frame around a button or a list (Tool.svelte, GfxToolbar.svelte) */
	const control = (a: Element) => !greyed(a) && (!!a.closest(ACTS) || !!a.querySelector(':scope > :is(button, select, input)'));
	const GREY = ':is(button, select, input):disabled, [aria-disabled=true]:is(button, [role=button])';
	const greyed = (a: Element) => a.matches(GREY) || !!a.querySelector(`:scope > :is(${GREY})`);
	let text = $state('');
	let pinned = $state(false);
	let anchor = $state.raw<Element | null>(null);
	let pos = $state('');
	let el = $state<HTMLDivElement>();
	let hide = () => {};
	const close = () => hide();
	$effect(() => { if (text && anchor && el) return follow(anchor, el, (p) => (pos = p), 336); });
	$effect(() => { if (pinned) return keepOpen(() => [anchor, el], close); });
	$effect(() => { if (hover.quiet) untrack(() => { if (!pinned) hide(); }); });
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
		/** when a tip was last open under the pointer */
		let lastOpen = -Infinity;
		/** tips shown so far */
		let shown = 0;
		/** just pressed: silent until the pointer has left it and come back */
		let pressed: Element | null = null;
		const show = (a: Element) => {
			const t = a.getAttribute('data-tip') ?? '';
			if (!t) return;
			anchor = a;
			text = t;
			shown++;
		};
		const over = (e: PointerEvent) => {
			if (e.pointerType === 'touch' || hover.quiet) return;
			const a = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
			if (a && a === pressed) return;
			pressed = null;
			if (a === cur || (pinned && (!a || a === anchor))) return;
			cur = a;
			if (text) lastOpen = e.timeStamp;
			const next = e.timeStamp - lastOpen < NEXT;
			clear();
			if (a) { const c = control(a); if (c && next) show(a); else timer = window.setTimeout(() => show(a), c ? WAIT : WAIT_TEXT); }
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
		const down = (e: PointerEvent) => {
			keyboard = false;
			lastOpen = -Infinity;
			if (!pinned) hide();
			const on = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
			pressed = on && control(on) ? on : null;
			const a = e.pointerType === 'mouse' ? null : ((e.target as Element | null)?.closest?.('[data-tip]') ?? null);
			if (!a || !control(a) || a.closest('[role=treeitem], input, select, textarea')) return;
			const x = e.clientX, y = e.clientY;
			// the click that ends a long press does not press the control
			const swallow = (q: Event) => { q.preventDefault(); q.stopPropagation(); };
			const hold = window.setTimeout(() => { show(a); document.addEventListener('click', swallow, { capture: true, once: true }); }, HOLD);
			const end = (q: PointerEvent) => { if (q.type === 'pointermove' && Math.hypot(q.clientX - x, q.clientY - y) < 10) return; clearTimeout(hold); if (q.type !== 'pointermove') setTimeout(() => document.removeEventListener('click', swallow, true), 50); for (const k of ENDS) document.removeEventListener(k, end, true); };
			for (const k of ENDS) document.addEventListener(k, end, true);
		};
		const key = () => { keyboard = true; if (!pinned) hide(); };
		const offTap = onTap((_, from) => {
			const a = from?.closest('[data-tip]') ?? null;
			if (!a || (from!.closest(ACTS) && !greyed(a))) return;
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
	.tip { position: fixed; z-index: 1100; max-width: min(336px, calc(100vw - 8px)); padding: 4px 6px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); font-size: 11px; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; pointer-events: none; box-shadow: 0 2px 8px var(--shadow); }
	.tip.pinned { overflow: auto; pointer-events: auto; user-select: text; }
</style>
