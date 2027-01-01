<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The names that can be typed into the field before it (results/expression-names.ts): a button at its end or Ctrl+Space opens
	// the list, typing narrows it by name and by plain words, Up, Down and Enter choose, Escape closes. The focus stays in the
	// field. A name goes in at the cursor, in place of the name that the cursor touches, as typed text: the Undo of the
	// field takes it back, and after the field is left the Undo of the model.
	import { tick } from 'svelte';
	import { fitting, wordAt, type ExprGroup, type ExprName } from '../results/expression-names';
	import { unitLabel } from '../gfx/units';
	import { follow, keepOpen } from './popover';
	import { COMBO, comboAttrs, setAttrs } from './combo';
	import type { Names } from './name-source';
	let { names, quiet = false, place = '' }: { names: Names; /** the button shows only while the field is used */ quiet?: boolean; /** style of its place */ place?: string } = $props();

	/** rows of one group before a word is typed, and after it */
	const SHORT = 40, LONG = 200;
	const uid = $props.id();
	let at = $state<HTMLSpanElement>(), box = $state<HTMLDivElement>();
	let groups = $state.raw<ExprGroup[] | null>(null), open = $state(false), typed = $state(''), cur = $state(0), pos = $state('visibility: hidden');
	const shown = $derived(fitting(groups ?? [], typed).map((g) => ({ ...g, all: g.names.length, names: g.names.slice(0, typed ? LONG : SHORT) })));
	const rows = $derived(shown.flatMap((g) => g.names));
	const starts = $derived(shown.map((_, i) => shown.slice(0, i).reduce((n, g) => n + g.names.length, 0)));
	const field = () => at?.previousElementSibling as HTMLInputElement | null;

	async function show(narrow: boolean) {
		const el = field();
		if (!el || el.readOnly || open) return;
		if (document.activeElement !== el) { el.focus(); await tick(); el.setSelectionRange(el.value.length, el.value.length); }
		typed = narrow ? wordAt(el.value, el.selectionStart ?? 0, el.selectionEnd ?? 0).typed : '';
		cur = 0; open = true; groups = null;
		groups = await names();
	}
	const hide = () => { open = false; pos = 'visibility: hidden'; };
	async function put(n: ExprName) {
		const el = field();
		if (!el) return;
		const text = el.value, w = wordAt(text, el.selectionStart ?? text.length, el.selectionEnd ?? text.length);
		// a function keeps the bracket that is there
		const call = n.back && text[w.to] === '(', word = call ? n.insert.slice(0, -2) : n.insert;
		el.focus();
		el.setSelectionRange(w.from, w.to);
		// as typed text, so that the Undo of the browser knows it
		if (!document.execCommand('insertText', false, word)) { el.setRangeText(word, w.from, w.to, 'end'); el.dispatchEvent(new InputEvent('input', { bubbles: true })); }
		const end = w.from + word.length + (call ? 1 : -(n.back ?? 0));
		hide();
		await tick();
		el.setSelectionRange(end, end);
	}
	function go(by: number) {
		if (!rows.length) return;
		cur = cur < 0 ? (by > 0 ? 0 : rows.length - 1) : (cur + by + rows.length) % rows.length;
		void tick().then(() => box?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
	}
	$effect(() => {
		const el = field();
		if (!el) return;
		const key = (e: KeyboardEvent) => {
			const mine = () => { e.preventDefault(); e.stopImmediatePropagation(); };
			if (e.ctrlKey && e.code === 'Space') { mine(); if (open) hide(); else void show(true); return; }
			if (!open) return;
			if (e.key === 'Escape') { mine(); hide(); }
			else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { mine(); go(e.key === 'ArrowDown' ? 1 : -1); }
			else if (e.key === 'Enter' && rows[cur]) { mine(); void put(rows[cur]!); }
		};
		// after a number or a sign nothing is chosen: Enter then keeps what was typed
		const input = () => { if (open) { typed = wordAt(el.value, el.selectionStart ?? 0).typed; cur = typed ? 0 : -1; if (box) box.scrollTop = 0; } };
		el.addEventListener('keydown', key, true);
		el.addEventListener('input', input);
		// later: a field that is taken away while in use loses the focus in the middle of an update
		const left = () => { if (open) queueMicrotask(hide); };
		el.addEventListener('blur', left);
		return () => { el.removeEventListener('keydown', key, true); el.removeEventListener('input', input); el.removeEventListener('blur', left); };
	});
	// the field itself says that it has a list, that it is open, and which row is chosen
	$effect(() => {
		const el = field();
		if (!el) return;
		setAttrs(el, COMBO);
		return () => setAttrs(el, Object.fromEntries([...Object.keys(COMBO), ...Object.keys(comboAttrs(false, '', -1))].map((k) => [k, null])));
	});
	$effect(() => { const el = field(); if (el) setAttrs(el, comboAttrs(open, uid, rows[cur] ? cur : -1)); });
	$effect(() => {
		const el = field(), b = box;
		if (!open || !b || !el) return;
		const off = [follow(el, b, (s) => (pos = s)), keepOpen(() => [b, at, el], hide)];
		return () => off.forEach((f) => f());
	});
</script>

<span class="at" class:quiet class:on={open} style={place} bind:this={at}>
	<!-- the press keeps the focus and the cursor of the field -->
	<button type="button" tabindex="-1" aria-label="Names for this field" aria-expanded={open} data-tip={open ? undefined : 'Names, parameters and functions\nCtrl Space'} onmousedown={(e) => e.preventDefault()} onclick={() => (open ? hide() : void show(false))}><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" /></svg></button>
	{#if open}
		<div class="box" bind:this={box} style={pos} role="listbox" tabindex="-1" aria-label="Names for this field" id="{uid}-l" onmousedown={(e) => e.preventDefault()}>
			{#each shown as g, i (g.id)}
				<div class="head" role="presentation">{g.title}</div>
				{#each g.names as n, k (n.insert)}
					{@const at = starts[i]! + k}
					<div class="n" class:cur={at === cur} role="option" id="{uid}-{at}" tabindex="-1" aria-selected={at === cur} data-name={n.insert} onpointermove={() => (cur = at)} onclick={() => void put(n)} onkeydown={() => {}}>
						<span class="mono">{n.insert}</span><span class="t">{n.text}</span><span class="u mono">{[n.value, n.unit === '1' ? '' : unitLabel(n.unit)].filter(Boolean).join(' ')}</span>
					</div>
				{/each}
				{#if g.all > g.names.length}<div class="note">{g.all - g.names.length} more: type a part of the name or of the words</div>{/if}
				{#if g.note}<div class="note">{g.note}</div>{/if}
				{#if !g.names.length && !g.note}<div class="note">None</div>{/if}
			{/each}
			{#if groups === null}<div class="note">Looking up the names</div>{:else if !shown.length}<div class="note">Nothing fits "{typed}"</div>{/if}
		</div>
	{/if}
</span>

<style>
	.at { position: relative; flex: none; align-self: stretch; width: 0; }
	.at > button { position: absolute; right: 1px; top: 1px; bottom: 1px; width: 16px; min-height: 0; height: auto; padding: 0; display: flex; align-items: center; justify-content: center; border: 0; background: var(--surface); color: var(--ink-3); }
	.at > button:hover, .on > button { color: var(--ink); background: var(--sel); }
	.at svg { width: 10px; height: 10px; fill: none; stroke: currentColor; stroke-width: 1.4; }
	.quiet > button { opacity: 0; pointer-events: none; }
	:global(input:is(:hover, :focus)) + .quiet > button, .quiet:hover > button, .quiet.on > button { opacity: 1; pointer-events: auto; }
	.box { position: fixed; z-index: 1050; width: 420px; max-width: calc(100vw - 8px); max-height: 340px; overflow: auto; overscroll-behavior: contain; padding: 0 0 3px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); box-shadow: 0 4px 14px var(--shadow); font-size: 12px; text-align: left; }
	.head { position: sticky; top: 0; padding: 4px 8px 2px; background: var(--pop); color: var(--ink-3); font-size: 11px; }
	.n { display: grid; grid-template-columns: minmax(96px, auto) minmax(0, 1fr) auto; gap: 10px; align-items: baseline; padding: 2px 8px; cursor: default; }
	.n.cur { background: var(--sel); }
	.t { color: var(--ink-2); overflow-wrap: anywhere; }
	.u { color: var(--ink-3); font-size: 11px; white-space: nowrap; }
	.note { padding: 2px 8px; color: var(--ink-3); font-size: 11px; }
	@media (pointer: coarse) { .n { padding: 8px; } .at > button { width: 24px; } .quiet > button { opacity: 1; pointer-events: auto; } }
</style>
